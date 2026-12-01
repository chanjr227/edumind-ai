const fs = require("fs/promises");

const prisma = require("../config/prisma");
const { extractPDFText } = require("../services/rag/pdfService");
const { splitTextIntoChunks } = require("../services/rag/textChunker");
const { generateEmbeddings } = require("../services/rag/embeddingService");

// ========================================
// UPLOAD PDF DOCUMENT
// ========================================

const uploadDocument = async (req, res) => {
  let document = null;
  let filePath = null;

  try {
    const userId = Number(req.user.id);

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF file.",
      });
    }

    filePath = req.file.path;

    // Simpan informasi dokumen.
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

    // Ekstraksi teks PDF.
    const pdf = await extractPDFText(filePath);

    // Pecah teks menjadi chunks.
    const chunks = splitTextIntoChunks(pdf.text, 1000, 200);

    if (chunks.length === 0) {
      throw new Error("No readable text found in PDF.");
    }

    // Generate embedding untuk seluruh chunks.
    const embeddings = await generateEmbeddings(
      chunks.map((chunk) => chunk.content),
      "RETRIEVAL_DOCUMENT",
    );

    if (embeddings.length !== chunks.length) {
      throw new Error("Embedding count does not match chunk count.");
    }

    // Simpan seluruh chunks sekaligus.
    await prisma.ragChunk.createMany({
      data: chunks.map((chunk, index) => ({
        documentId: document.id,
        chunkIndex: chunk.index,
        content: chunk.content,
        embedding: embeddings[index],
      })),
    });

    // Update status dokumen.
    const completedDocument = await prisma.ragDocument.update({
      where: { id: document.id },
      data: {
        pageCount: pdf.pageCount,
        status: "READY",
      },
    });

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
    console.error("RAG Upload Error:", error.message);

    if (document) {
      try {
        await prisma.ragDocument.update({
          where: { id: document.id },
          data: {
            status: "FAILED",
            errorMessage: error.message.substring(0, 500),
          },
        });
      } catch (updateError) {
        console.error("Failed to update document status:", updateError.message);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Failed to process PDF document.",
    });
  } finally {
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
// SEMANTIC SEARCH
// ========================================

const searchDocuments = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const { query } = req.body;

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

    // Generate embedding dari pertanyaan pengguna.
    const queryEmbeddings = await generateEmbeddings(
      [query.trim()],
      "RETRIEVAL_QUERY",
    );

    const queryVector = queryEmbeddings[0];

    if (!queryVector) {
      throw new Error("Failed to generate query embedding.");
    }

    // Ambil chunk dari dokumen milik pengguna.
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
          results: [],
        },
      });
    }

    // Hitung kemiripan setiap chunk.
    const results = chunks
      .map((chunk) => ({
        chunkId: chunk.id,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        document: chunk.document,
        score: cosineSimilarity(queryVector, chunk.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    return res.status(200).json({
      success: true,
      message: "Semantic search completed successfully.",
      data: {
        query,
        results,
      },
    });
  } catch (error) {
    console.error("RAG Search Error:", error.message);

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
};
