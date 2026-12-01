const prisma = require("../config/prisma");
const { generateAIResponse } = require("../services/aiService");
const { generateEmbeddings } = require("../services/rag/embeddingService");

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
// RETRIEVE RELEVANT PDF CONTEXT
// ========================================

const retrieveRelevantContext = async (userId, message) => {
  // Ambil chunks hanya dari dokumen milik pengguna
  // yang sudah selesai diproses.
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
    return {
      context: "",
      sources: [],
    };
  }

  // Buat embedding dari pertanyaan terbaru.
  const queryEmbeddings = await generateEmbeddings(
    [message],
    "RETRIEVAL_QUERY",
  );

  const queryVector = queryEmbeddings[0];

  if (!queryVector) {
    throw new Error("Failed to generate query embedding.");
  }

  // Hitung similarity seluruh chunks.
  const rankedChunks = chunks
    .map((chunk) => ({
      chunkId: chunk.id,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      document: chunk.document,
      score: cosineSimilarity(queryVector, chunk.embedding),
    }))
    .sort((a, b) => b.score - a.score);

  // Hanya gunakan hasil yang cukup relevan.
  const relevantChunks = rankedChunks
    .filter((chunk) => chunk.score >= 0.55)
    .slice(0, 5);

  if (relevantChunks.length === 0) {
    return {
      context: "",
      sources: [],
    };
  }

  // Susun konteks untuk Gemini.
  const context = relevantChunks
    .map(
      (chunk, index) => `
[Sumber ${index + 1}]
Nama dokumen: ${chunk.document.originalName}
Bagian: ${chunk.chunkIndex + 1}
Isi materi:
${chunk.content}
`,
    )
    .join("\n");

  // Siapkan informasi sumber untuk frontend.
  const sources = relevantChunks.map((chunk, index) => ({
    sourceNumber: index + 1,
    documentId: chunk.document.id,
    documentName: chunk.document.originalName,
    chunkId: chunk.chunkId,
    chunkIndex: chunk.chunkIndex,
    score: Number(chunk.score.toFixed(4)),
  }));

  return {
    context,
    sources,
  };
};

// ========================================
// CHAT WITH AI
// ========================================

const chatWithAI = async (req, res) => {
  let savedUserMessage = null;

  try {
    const userId = Number(req.user.id);
    const { message, sessionId } = req.body;

    // Validate message.
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message is required.",
      });
    }

    if (message.length > 10000) {
      return res.status(400).json({
        success: false,
        message: "Message is too long. Maximum 10000 characters.",
      });
    }

    // Validate session ID.
    const parsedSessionId = Number(sessionId);

    if (!Number.isSafeInteger(parsedSessionId) || parsedSessionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid sessionId is required.",
      });
    }

    // Find session belonging to the logged-in user.
    const session = await prisma.chatSession.findFirst({
      where: {
        id: parsedSessionId,
        userId,
      },
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Chat session not found.",
      });
    }

    // Retrieve previous conversation messages.
    const previousMessages = await prisma.chatMessage.findMany({
      where: {
        sessionId: parsedSessionId,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 12,
      select: {
        role: true,
        content: true,
      },
    });

    const history = previousMessages.reverse();

    // Retrieve relevant PDF context before saving the new message.
    const { context, sources } = await retrieveRelevantContext(
      userId,
      message.trim(),
    );

    // Save user's message.
    savedUserMessage = await prisma.chatMessage.create({
      data: {
        sessionId: parsedSessionId,
        role: "USER",
        content: message.trim(),
      },
    });

    // Generate response using Gemini + RAG context.
    const answer = await generateAIResponse({
      message: message.trim(),
      history,
      context,
    });

    // Save AI response.
    const assistantMessage = await prisma.chatMessage.create({
      data: {
        sessionId: parsedSessionId,
        role: "ASSISTANT",
        content: answer,
      },
    });

    // Automatically generate title from the first message.
    const generatedTitle =
      message.trim().length > 60
        ? `${message.trim().substring(0, 57)}...`
        : message.trim();

    await prisma.chatSession.update({
      where: {
        id: parsedSessionId,
      },
      data: {
        updatedAt: new Date(),
        ...(session.title === "New Chat" ? { title: generatedTitle } : {}),
      },
    });

    return res.status(200).json({
      success: true,
      message: "AI response generated successfully.",
      data: {
        sessionId: parsedSessionId,
        answer,
        sources,
        userMessage: savedUserMessage,
        assistantMessage,
      },
    });
  } catch (error) {
    console.error("AI Controller Error:", error.message);

    // Remove unanswered user message if AI generation fails.
    if (savedUserMessage) {
      try {
        await prisma.chatMessage.delete({
          where: {
            id: savedUserMessage.id,
          },
        });
      } catch (deleteError) {
        console.error(
          "Failed to clean up unanswered message:",
          deleteError.message,
        );
      }
    }

    const status = error.status || error.statusCode;

    if (status === 429) {
      return res.status(429).json({
        success: false,
        message: "Gemini API quota exceeded. Please try again later.",
      });
    }

    if (status === 503) {
      return res.status(503).json({
        success: false,
        message: "AI service is temporarily unavailable. Please try again.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to generate AI response.",
    });
  }
};

module.exports = {
  chatWithAI,
};
