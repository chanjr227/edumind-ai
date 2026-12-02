const fs = require("fs/promises");

const { optimizeContext } = require("../services/rag/contextOptimizer");

const prisma = require("../config/prisma");
const { extractPDFText } = require("../services/rag/pdfService");
const { splitTextIntoChunks } = require("../services/rag/textChunker");
const { generateEmbeddings } = require("../services/rag/embeddingService");
const { searchBM25 } = require("../services/rag/bm25Service");

// ========================================
// UPLOAD PDF DOCUMENT
// ========================================

const uploadDocument = async (req, res) => {
  let document = null;
  let filePath = null;

  try {
    // 1. Validate authenticated user
    const userId = Number(req.user?.id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid authenticated user.",
      });
    }

    // 2. Validate uploaded file
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a PDF file to upload.",
      });
    }

    filePath = req.file.path;

    if (
      req.file.mimetype !== "application/pdf" ||
      !req.file.originalname.toLowerCase().endsWith(".pdf")
    ) {
      return res.status(400).json({
        success: false,
        message: "Only PDF files are allowed.",
      });
    }

    // 3. Create document record
    document = await prisma.ragDocument.create({
      data: {
        userId,
        originalName: req.file.originalname,
        storedName: req.file.filename,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        status: "PROCESSING",
      },
    });

    // 4. Extract PDF text
    const pdf = await extractPDFText(filePath);

    if (!pdf.text || !pdf.text.trim()) {
      throw new Error("No readable text found in PDF.");
    }

    // 5. Split extracted text into chunks
    const chunks = splitTextIntoChunks(pdf.text, 1000, 200);

    if (!chunks.length) {
      throw new Error("PDF does not contain valid text chunks.");
    }

    // 6. Generate document embeddings
    const embeddings = await generateEmbeddings(
      chunks.map((chunk) => chunk.content),
      "RETRIEVAL_DOCUMENT",
    );

    if (
      !Array.isArray(embeddings) ||
      embeddings.length !== chunks.length ||
      embeddings.some(
        (embedding) =>
          !Array.isArray(embedding) ||
          embedding.length === 0 ||
          embedding.some((value) => !Number.isFinite(value)),
      )
    ) {
      throw new Error("Invalid document embeddings generated.");
    }

    // 7. Save chunks and update document atomically
    const completedDocument = await prisma.$transaction(async (tx) => {
      await tx.ragChunk.createMany({
        data: chunks.map((chunk, index) => ({
          documentId: document.id,
          chunkIndex: chunk.index,
          content: chunk.content,
          embedding: embeddings[index],
        })),
      });

      return tx.ragDocument.update({
        where: { id: document.id },
        data: {
          pageCount: pdf.pageCount,
          status: "READY",
          errorMessage: null,
        },
      });
    });

    // 8. Return success response
    return res.status(201).json({
      success: true,
      message: "PDF uploaded and processed successfully.",
      data: {
        document: completedDocument,
        totalChunks: chunks.length,
        totalCharacters: pdf.text.length,
        pageCount: pdf.pageCount,
      },
    });
  } catch (error) {
    console.error("RAG Upload Error:", error);

    // 9. Mark document as failed
    if (document) {
      try {
        await prisma.ragDocument.update({
          where: { id: document.id },
          data: {
            status: "FAILED",
            errorMessage: String(error.message).substring(0, 500),
          },
        });
      } catch (updateError) {
        console.error("Failed to update document status:", updateError.message);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Failed to process PDF document.",
      ...(process.env.NODE_ENV === "development" && {
        error: error.message,
      }),
    });
  } finally {
    // 10. Remove temporary uploaded file
    if (filePath) {
      try {
        await fs.unlink(filePath);
      } catch (fileError) {
        console.error("Failed to delete temporary PDF:", fileError.message);
      }
    }
  }
};

// ========================================
// GET USER DOCUMENTS
// ========================================

const getUserDocuments = async (req, res) => {
  try {
    const userId = Number(req.user.id);

    const documents = await prisma.ragDocument.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { chunks: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      data: documents,
    });
  } catch (error) {
    console.error("Get RAG Documents Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve documents.",
    });
  }
};

// ========================================
// GET DOCUMENT DETAIL
// ========================================

const getDocumentDetail = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const documentId = Number(req.params.id);

    if (!Number.isSafeInteger(documentId) || documentId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    // Pastikan dokumen merupakan milik pengguna yang login.
    const document = await prisma.ragDocument.findFirst({
      where: {
        id: documentId,
        userId,
      },
      include: {
        _count: {
          select: {
            chunks: true,
          },
        },
        chunks: {
          orderBy: {
            chunkIndex: "asc",
          },
          select: {
            id: true,
            chunkIndex: true,
            content: true,
            createdAt: true,
          },
        },
      },
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...document,
        totalChunks: document._count.chunks,
        totalCharacters: document.chunks.reduce(
          (total, chunk) => total + chunk.content.length,
          0,
        ),
      },
    });
  } catch (error) {
    console.error("Get RAG Document Detail Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve document details.",
    });
  }
};

// ========================================
// DELETE USER DOCUMENT
// ========================================

const deleteUserDocument = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const documentId = Number(req.params.id);

    if (!Number.isSafeInteger(documentId) || documentId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
    }

    const result = await prisma.ragDocument.deleteMany({
      where: {
        id: documentId,
        userId,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Document not found.",
      });
    }

    // Chunks ikut terhapus karena onDelete: Cascade.
    return res.status(200).json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    console.error("Delete RAG Document Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to delete document.",
    });
  }
};

// ========================================
// COSINE SIMILARITY
// ========================================

const cosineSimilarity = (vectorA, vectorB) => {
  if (
    !Array.isArray(vectorA) ||
    !Array.isArray(vectorB) ||
    vectorA.length !== vectorB.length ||
    vectorA.length === 0
  ) {
    return 0;
  }

  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < vectorA.length; i++) {
    dotProduct += vectorA[i] * vectorB[i];
    magnitudeA += vectorA[i] * vectorA[i];
    magnitudeB += vectorB[i] * vectorB[i];
  }

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
};

// ========================================
// HYBRID RETRIEVAL HELPERS
// ========================================

const STOPWORDS = new Set([
  "apa",
  "itu",
  "yang",
  "dan",
  "atau",
  "di",
  "ke",
  "dari",
  "untuk",
  "dengan",
  "pada",
  "adalah",
  "merupakan",
  "bagaimana",
  "mengapa",
  "jelaskan",
  "sebutkan",
  "tentang",
  "dalam",
  "secara",
  "sebuah",
  "suatu",
  "the",
  "is",
  "of",
  "a",
  "an",
  "and",
  "to",
]);

const normalizeText = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const tokenize = (text) => {
  return [
    ...new Set(
      normalizeText(text)
        .split(" ")
        .filter((word) => word.length > 1 && !STOPWORDS.has(word)),
    ),
  ];
};

// Mengidentifikasi maksud pertanyaan.
const detectSearchIntent = (query) => {
  const normalized = normalizeText(query);

  if (/\b(apa itu|pengertian|definisi|jelaskan)\b/.test(normalized)) {
    return "DEFINITION";
  }

  if (/\b(komponen|elemen|unsur|bagian|terdiri)\b/.test(normalized)) {
    return "COMPONENTS";
  }

  if (/\b(contoh|penerapan|aplikasi|implementasi)\b/.test(normalized)) {
    return "EXAMPLES";
  }

  if (/\b(manfaat|keuntungan|kelebihan|fungsi)\b/.test(normalized)) {
    return "BENEFITS";
  }

  return "GENERAL";
};

// Mengukur kecocokan kata kunci.
const calculateKeywordScore = (query, content) => {
  const queryTokens = tokenize(query);
  const contentTokens = new Set(tokenize(content));

  if (queryTokens.length === 0) return 0;

  const matchedTokens = queryTokens.filter((token) => contentTokens.has(token));

  return matchedTokens.length / queryTokens.length;
};

// Mengukur kecocokan isi dengan maksud pertanyaan.

const calculateIntentScore = (intent, content) => {
  const normalized = normalizeText(content);

  const intentKeywords = {
    DEFINITION: [
      "definisi internet of things",
      "definisi iot",
      "pengertian internet of things",
      "pengertian iot",
      "konsep dimana",
      "iot adalah",
      "iot merupakan",
    ],

    COMPONENTS: [
      "komponen utama",
      "elemen inti",
      "sensor dan aktuator",
      "pemrosesan data",
      "antarmuka pengguna",
      "konektivitas",
      "arsitektur iot",
    ],

    EXAMPLES: [
      "smart cities",
      "smart city",
      "smart homes",
      "smart home",
      "healthcare",
      "manufacturing",
      "smart retail",
      "smart agriculture",
      "pertanian pintar",
      "kendaraan otonom",
      "smart transportation",
      "wearable devices",
      "perangkat wearable",
      "industrial iot",
      "smart factory",
    ],

    BENEFITS: [
      "efisiensi operasional",
      "menghemat energi",
      "penghematan biaya",
      "otomatisasi proses",
      "pemantauan jarak jauh",
    ],

    GENERAL: [],
  };

  const keywords = intentKeywords[intent] || [];

  if (keywords.length === 0) return 0;

  const matchedKeywords = keywords.filter((keyword) =>
    normalized.includes(normalizeText(keyword)),
  );

  // Satu kecocokan tidak langsung mendapatkan nilai penuh.
  return Math.min(matchedKeywords.length / 2, 1);
};

// Menggabungkan semantic score dan keyword score.
const calculateRerankScore = ({ semanticScore, keywordScore, intentScore }) => {
  return semanticScore * 0.65 + keywordScore * 0.25 + intentScore * 0.1;
};

// ========================================
// SEMANTIC SEARCH
// ========================================

// ========================================
// HYBRID SEARCH + RERANKING
// ========================================

const searchDocuments = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const { query } = req.body;

    // ========================================
    // 1. VALIDATE QUERY
    // ========================================

    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({
        success: false,
        message: "Search query is required.",
      });
    }

    if (query.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Search query is too long.",
      });
    }

    const cleanQuery = query.trim();

    // ========================================
    // 2. GENERATE QUERY EMBEDDING
    // ========================================

    const queryEmbeddings = await generateEmbeddings(
      [cleanQuery],
      "RETRIEVAL_QUERY",
    );

    const queryVector = queryEmbeddings[0];

    if (!Array.isArray(queryVector) || queryVector.length === 0) {
      throw new Error("Failed to generate query embedding.");
    }

    // ========================================
    // 3. RETRIEVE USER DOCUMENT CHUNKS
    // ========================================

    const chunks = await prisma.ragChunk.findMany({
      where: {
        document: {
          is: {
            userId,
            status: "READY",
          },
        },
      },
      include: {
        document: {
          select: {
            id: true,
            originalName: true,
          },
        },
      },
    });

    if (chunks.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No documents available for searching.",
        data: {
          query: cleanQuery,
          searchMode: "HYBRID_BM25_RRF",
          detectedIntent: detectSearchIntent(cleanQuery),
          totalChunks: 0,
          totalCandidates: 0,
          results: [],
          contextOptimization: null,
          context: [],
        },
      });
    }

    // ========================================
    // 4. DETECT SEARCH INTENT
    // ========================================

    const intent = detectSearchIntent(cleanQuery);

    // ========================================
    // 5. DENSE RETRIEVAL
    // ========================================

    const scoredChunks = chunks.map((chunk) => {
      const semanticScore = cosineSimilarity(queryVector, chunk.embedding);

      return {
        chunkId: chunk.id,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        document: chunk.document,
        score: semanticScore,
        keywordScore: calculateKeywordScore(cleanQuery, chunk.content),
      };
    });

    const semanticCandidates = [...scoredChunks]
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    // Simpan ranking semantic.
    const semanticRankMap = new Map(
      semanticCandidates.map((chunk, index) => [chunk.chunkId, index + 1]),
    );

    // ========================================
    // 6. SPARSE RETRIEVAL WITH BM25
    // ========================================

    const bm25Candidates = searchBM25(
      cleanQuery,
      chunks.map((chunk) => ({
        id: chunk.id,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        document: chunk.document,
      })),
      {
        k1: 1.5,
        b: 0.75,
        limit: 20,
      },
    );

    const bm25RankMap = new Map(
      bm25Candidates.map((chunk, index) => [chunk.id, index + 1]),
    );

    const bm25ScoreMap = new Map(
      bm25Candidates.map((chunk) => [chunk.id, chunk.bm25Score]),
    );

    // ========================================
    // 7. CANDIDATE FUSION
    // ========================================

    const candidateIds = new Set([
      ...semanticRankMap.keys(),
      ...bm25RankMap.keys(),
    ]);

    const chunkMap = new Map(
      scoredChunks.map((chunk) => [chunk.chunkId, chunk]),
    );

    const RRF_K = 60;

    const candidates = [...candidateIds].map((chunkId) => {
      const chunk = chunkMap.get(chunkId);

      const semanticRank = semanticRankMap.get(chunkId) || null;

      const bm25Rank = bm25RankMap.get(chunkId) || null;

      const semanticRRF = semanticRank ? 1 / (RRF_K + semanticRank) : 0;

      const bm25RRF = bm25Rank ? 1 / (RRF_K + bm25Rank) : 0;

      const rrfScore = semanticRRF + bm25RRF;

      return {
        ...chunk,
        semanticRank,
        bm25Rank,
        bm25Score: bm25ScoreMap.get(chunkId) || 0,
        rrfScore,
      };
    });

    // ========================================
    // 8. NORMALIZE RRF SCORE
    // ========================================

    const maxRRFScore = Math.max(
      ...candidates.map((chunk) => chunk.rrfScore),
      0,
    );

    // ========================================
    // 9. INTENT-AWARE RERANKING
    // ========================================

    const rerankedResults = candidates
      .map((chunk) => {
        const intentScore = calculateIntentScore(intent, chunk.content);

        const normalizedRRFScore =
          maxRRFScore > 0 ? chunk.rrfScore / maxRRFScore : 0;

        // RRF is the primary relevance signal.
        // Intent score provides an additional boost.
        const rerankScore = normalizedRRFScore * 0.9 + intentScore * 0.1;

        return {
          ...chunk,
          normalizedRRFScore,
          intentScore,
          rerankScore,
        };
      })
      .sort((a, b) => b.rerankScore - a.rerankScore)
      .slice(0, 5);

    // ========================================
    // 10. CONTEXT OPTIMIZATION
    // ========================================

    const optimizedContext = optimizeContext(
      rerankedResults,
      chunks.map((chunk) => ({
        id: chunk.id,
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        document: chunk.document,
      })),
      {
        intent,
        tokenBudget: 3000,
        maxTopK: 5,
        expansionLimit: 2,
      },
    );

    // ========================================
    // 11. RETURN SEARCH RESULTS
    // ========================================

    return res.status(200).json({
      success: true,
      message:
        "Hybrid search with context optimization completed successfully.",
      data: {
        query: cleanQuery,
        searchMode: "HYBRID_BM25_RRF",
        detectedIntent: intent,

        totalChunks: chunks.length,
        semanticCandidates: semanticCandidates.length,
        bm25Candidates: bm25Candidates.length,
        totalCandidates: candidates.length,

        fusionMethod: "RECIPROCAL_RANK_FUSION",
        rerankingMethod: "INTENT_AWARE_RERANKING",

        // Original relevance-ranked search results.
        results: rerankedResults,

        // Optimized context for downstream AI usage.
        contextOptimization: {
          dynamicTopK: optimizedContext.dynamicTopK,
          originalCandidates: optimizedContext.originalCandidates,
          primaryChunks: optimizedContext.primaryChunks,
          expandedChunks: optimizedContext.expandedChunks,
          uniqueChunks: optimizedContext.uniqueChunks,
          selectedChunks: optimizedContext.selectedChunks,
          totalTokens: optimizedContext.totalTokens,
          tokenBudget: optimizedContext.tokenBudget,
          remainingTokens: optimizedContext.remainingTokens,
        },

        // Context chunks, including adjacent chunks.
        context: optimizedContext.chunks,
      },
    });
  } catch (error) {
    console.error("RAG Hybrid Search Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to search documents.",
    });
  }
};

// ========================================
// EXPORT CONTROLLERS
// ========================================

module.exports = {
  uploadDocument,
  getUserDocuments,
  deleteUserDocument,
  searchDocuments,
  getDocumentDetail,
};
