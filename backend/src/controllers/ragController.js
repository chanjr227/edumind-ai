const fs = require("fs/promises");

const prisma = require("../config/prisma");
const { extractPDFText } = require("../services/rag/pdfService");
const { splitTextIntoChunks } = require("../services/rag/textChunker");
const { generateEmbeddings } = require("../services/rag/embeddingService");
const { retrieveHybridContext } = require("../services/rag/retrievalService");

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
// SEMANTIC SEARCH - SHARED HYBRID RETRIEVAL
// ========================================

const searchDocuments = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const { query } = req.body;

    // 1. Validate query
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

    // 2. Retrieve user's READY document chunks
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

    // 3. Handle empty knowledge base
    if (chunks.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No documents available for searching.",
        data: {
          query: cleanQuery,
          searchMode: "HYBRID_BM25_RRF",
          detectedIntent: "GENERAL",
          totalChunks: 0,
          semanticCandidates: 0,
          bm25Candidates: 0,
          totalCandidates: 0,
          fusionMethod: "RECIPROCAL_RANK_FUSION",
          rerankingMethod: "INTENT_AWARE_RERANKING",
          results: [],
          contextOptimization: null,
          context: [],
        },
      });
    }

    // 4. Execute shared hybrid retrieval pipeline
    const retrieval = await retrieveHybridContext(chunks, cleanQuery, {
      semanticTopK: 20,
      bm25TopK: 20,
      finalTopK: 5,
      tokenBudget: 3000,
      expansionLimit: 2,
    });

    const optimizedContext = retrieval.optimizedContext;

    // 5. Return search response
    return res.status(200).json({
      success: true,
      message:
        "Hybrid search with context optimization completed successfully.",
      data: {
        query: cleanQuery,
        searchMode: retrieval.retrievalMethod,
        detectedIntent: retrieval.intent,

        totalChunks: retrieval.totalChunks,
        semanticCandidates: retrieval.semanticCandidates.length,
        bm25Candidates: retrieval.bm25Candidates.length,
        totalCandidates: retrieval.candidates.length,

        fusionMethod: retrieval.fusionMethod,
        rerankingMethod: "INTENT_AWARE_RERANKING",

        results: retrieval.rankedResults,

        contextOptimization: optimizedContext
          ? {
              dynamicTopK: optimizedContext.dynamicTopK,
              originalCandidates: optimizedContext.originalCandidates,
              primaryChunks: optimizedContext.primaryChunks,
              expandedChunks: optimizedContext.expandedChunks,
              uniqueChunks: optimizedContext.uniqueChunks,
              selectedChunks: optimizedContext.selectedChunks,
              totalTokens: optimizedContext.totalTokens,
              tokenBudget: optimizedContext.tokenBudget,
              remainingTokens: optimizedContext.remainingTokens,
            }
          : null,

        context: optimizedContext?.chunks ?? [],
      },
    });
  } catch (error) {
    console.error("RAG Hybrid Search Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to search documents.",
      ...(process.env.NODE_ENV === "development" && {
        error: error.message,
      }),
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
