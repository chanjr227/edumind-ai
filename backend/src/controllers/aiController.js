const prisma = require("../config/prisma");
const { generateAIResponse } = require("../services/aiService");
const { generateEmbeddings } = require("../services/rag/embeddingService");
const { optimizeContext } = require("../services/rag/contextOptimizer");
const { rerankCandidates } = require("../services/rag/rerankingService");

// ========================================
// CONFIGURATION
// ========================================

const SEMANTIC_TOP_K = 20;
const FINAL_TOP_K = 5;

const CONTEXT_TOKEN_BUDGET = 3000;
const CONTEXT_EXPANSION_LIMIT = 1;

const MIN_SIMILARITY_THRESHOLD = 0.65;

const NO_RELEVANT_CONTEXT_MESSAGE =
  "Maaf, informasi untuk menjawab pertanyaan tersebut tidak ditemukan atau belum memiliki relevansi yang cukup dalam dokumen pembelajaran yang tersedia. Silakan ajukan pertanyaan berdasarkan materi yang sudah diunggah.";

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
    const valueA = vectorA[i];
    const valueB = vectorB[i];

    if (
      typeof valueA !== "number" ||
      typeof valueB !== "number" ||
      !Number.isFinite(valueA) ||
      !Number.isFinite(valueB)
    ) {
      return 0;
    }

    dotProduct += valueA * valueB;
    magnitudeA += valueA * valueA;
    magnitudeB += valueB * valueB;
  }

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  const similarity =
    dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));

  return Math.max(-1, Math.min(1, similarity));
};

// ========================================
// SEARCH INTENT DETECTION
// ========================================

const detectSearchIntent = (query) => {
  const normalizedQuery = query.toLowerCase().replace(/\s+/g, " ").trim();

  // COMPARISON
  if (
    /\b(perbedaan|beda antara|bandingkan|dibandingkan|perbandingan|persamaan dan perbedaan|lebih baik|mana yang lebih)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "COMPARISON";
  }

  // DEFINITION
  if (
    /\b(apa itu|apa yang dimaksud|pengertian|definisi|arti dari|maksud dari|jelaskan arti|what is)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "DEFINITION";
  }

  // FUNCTION
  if (
    /\b(fungsi|kegunaan|peran|digunakan untuk|bertugas untuk|berfungsi sebagai)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "FUNCTION";
  }

  // EXAMPLES
  if (
    /\b(contoh|penerapan|implementasi|dalam kehidupan|misalnya|aplikasi|studi kasus)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "EXAMPLES";
  }

  // COMPONENTS
  if (
    /\b(komponen|bagian|elemen|unsur|struktur|terdiri dari|jenis jenis|jenis-jenis)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "COMPONENTS";
  }

  // BENEFITS
  if (
    /\b(manfaat|keuntungan|kelebihan|benefit|advantages|dampak positif)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "BENEFITS";
  }

  // EXPLANATION
  if (
    /\b(bagaimana|mengapa|kenapa|cara kerja|proses kerja|penyebab|alasan|jelaskan proses)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "EXPLANATION";
  }

  return "GENERAL";
};

// ========================================
// RETRIEVAL DIAGNOSTICS
// ========================================

const buildRetrievalDiagnostics = (
  semanticResults = [],
  rerankedResults = [],
  passedThreshold = false,
) => ({
  topSimilarityScore: semanticResults[0]?.semanticScore ?? 0,

  topCandidates: semanticResults.slice(0, 5).map((chunk) => ({
    chunkId: chunk.chunkId,
    chunkIndex: chunk.chunkIndex,
    similarityScore: Number(chunk.semanticScore.toFixed(4)),
  })),

  rerankedCandidates: rerankedResults.slice(0, 5).map((chunk) => ({
    chunkId: chunk.chunkId,
    chunkIndex: chunk.chunkIndex,
    semanticScore: Number(chunk.semanticScore.toFixed(4)),
    keywordScore: Number(chunk.keywordScore.toFixed(4)),
    intentScore: chunk.intentScore,
    rerankScore: Number(chunk.rerankScore.toFixed(4)),
    relevanceRank: chunk.relevanceRank,
  })),

  relevanceThreshold: MIN_SIMILARITY_THRESHOLD,
  passedThreshold,
});

// ========================================
// RETRIEVE RELEVANT PDF CONTEXT
// SEMANTIC SEARCH + INTENT-AWARE RERANKING
// ========================================

const retrieveRelevantContext = async (userId, message) => {
  // 1. Retrieve chunks from the user's READY documents.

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

  // 2. Detect query intent.

  const intent = detectSearchIntent(message);

  // 3. Handle users without available documents.

  if (chunks.length === 0) {
    return {
      context: "",
      sources: [],
      hasRelevantContext: false,

      metadata: {
        searchMode: "SEMANTIC_COSINE",
        detectedIntent: intent,

        totalChunks: 0,
        semanticCandidates: 0,
        relevantCandidates: 0,
        totalCandidates: 0,

        retrievalMethod: "COSINE_SIMILARITY",
        rankingMethod: "SEMANTIC_KEYWORD_INTENT_RERANKING",

        retrievalDiagnostics: buildRetrievalDiagnostics([], [], false),

        contextOptimization: null,
      },
    };
  }

  // 4. Generate query embedding.

  const queryEmbeddings = await generateEmbeddings(
    [message],
    "RETRIEVAL_QUERY",
  );

  const queryVector = queryEmbeddings[0];

  if (
    !Array.isArray(queryVector) ||
    queryVector.length === 0 ||
    !queryVector.every(
      (value) => typeof value === "number" && Number.isFinite(value),
    )
  ) {
    throw new Error("Failed to generate a valid query embedding.");
  }

  // 5. Calculate semantic similarity for every chunk.

  const semanticResults = chunks
    .map((chunk) => {
      const semanticScore = cosineSimilarity(queryVector, chunk.embedding);

      return {
        id: chunk.id,
        chunkId: chunk.id,
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        document: chunk.document,

        semanticScore,
        score: semanticScore,
      };
    })
    .sort((a, b) => b.semanticScore - a.semanticScore)
    .slice(0, SEMANTIC_TOP_K);

  // 6. Apply semantic similarity threshold.

  const relevantResults = semanticResults.filter(
    (chunk) => chunk.semanticScore >= MIN_SIMILARITY_THRESHOLD,
  );

  // 7. Apply intent-aware reranking.

  const rerankedResults = rerankCandidates(relevantResults, message, intent);

  // 8. Select final primary candidates.

  const rankedResults = rerankedResults.slice(0, FINAL_TOP_K);

  const retrievalDiagnostics = buildRetrievalDiagnostics(
    semanticResults,
    rerankedResults,
    rankedResults.length > 0,
  );

  // 9. Handle no relevant context.

  if (rankedResults.length === 0) {
    return {
      context: "",
      sources: [],
      hasRelevantContext: false,

      metadata: {
        searchMode: "SEMANTIC_COSINE",
        detectedIntent: intent,

        totalChunks: chunks.length,
        semanticCandidates: semanticResults.length,
        relevantCandidates: relevantResults.length,
        totalCandidates: 0,

        retrievalMethod: "COSINE_SIMILARITY",
        rankingMethod: "SEMANTIC_KEYWORD_INTENT_RERANKING",

        retrievalDiagnostics,

        contextOptimization: null,
      },
    };
  }

  // 10. Prepare all chunks for adjacent chunk expansion.

  const allChunks = chunks.map((chunk) => ({
    id: chunk.id,
    documentId: chunk.documentId,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    document: chunk.document,
  }));

  // 11. Optimize retrieved context.

  const optimizedContext = optimizeContext(rankedResults, allChunks, {
    intent,
    tokenBudget: CONTEXT_TOKEN_BUDGET,
    maxTopK: FINAL_TOP_K,
    expansionLimit: CONTEXT_EXPANSION_LIMIT,
  });

  // 12. Build source attribution.

  const selectedChunks = optimizedContext.chunks;

  const sources = selectedChunks.map((chunk, index) => ({
    sourceNumber: index + 1,
    documentId: chunk.document.id,
    documentName: chunk.document.originalName,
    chunkId: chunk.id,
    chunkIndex: chunk.chunkIndex,

    sourceRole: chunk.sourceRole,
    parentChunkId: chunk.parentChunkId || null,

    score: typeof chunk.score === "number" ? Number(chunk.score.toFixed(4)) : 0,

    semanticScore:
      typeof chunk.semanticScore === "number"
        ? Number(chunk.semanticScore.toFixed(4))
        : null,

    keywordScore:
      typeof chunk.keywordScore === "number"
        ? Number(chunk.keywordScore.toFixed(4))
        : null,

    intentScore: chunk.intentScore ?? null,

    rerankScore:
      typeof chunk.rerankScore === "number"
        ? Number(chunk.rerankScore.toFixed(4))
        : null,
  }));

  // 13. Build context for Gemini.

  const context = selectedChunks
    .map((chunk, index) => {
      const sourceRole =
        chunk.sourceRole === "ADJACENT" ? "Konteks tambahan" : "Hasil relevan";

      return `
[Sumber ${index + 1}]
Nama dokumen: ${chunk.document.originalName}
Bagian: ${chunk.chunkIndex + 1}
Jenis konteks: ${sourceRole}
Isi materi:
${chunk.content}
`;
    })
    .join("\n");

  // 14. Return retrieval results and metadata.

  return {
    context,
    sources,
    hasRelevantContext: true,

    metadata: {
      searchMode: "SEMANTIC_COSINE",
      detectedIntent: intent,

      totalChunks: chunks.length,
      semanticCandidates: semanticResults.length,
      relevantCandidates: relevantResults.length,
      totalCandidates: rankedResults.length,

      retrievalMethod: "COSINE_SIMILARITY",
      rankingMethod: "SEMANTIC_KEYWORD_INTENT_RERANKING",

      retrievalDiagnostics,

      contextOptimization: {
        dynamicTopK: optimizedContext.dynamicTopK,
        originalCandidates: optimizedContext.originalCandidates,
        primaryChunks: optimizedContext.primaryChunks,
        expandedChunks: optimizedContext.expandedChunks,
        adjacentChunks: optimizedContext.adjacentChunks,
        uniqueChunks: optimizedContext.uniqueChunks,
        selectedChunks: optimizedContext.selectedChunks,
        totalTokens: optimizedContext.totalTokens,
        tokenBudget: optimizedContext.tokenBudget,
        remainingTokens: optimizedContext.remainingTokens,
      },
    },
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

    // 1. Validate message.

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

    // 2. Validate session ID.

    const parsedSessionId = Number(sessionId);

    if (!Number.isSafeInteger(parsedSessionId) || parsedSessionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid sessionId is required.",
      });
    }

    // 3. Find session belonging to the logged-in user.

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

    // 4. Retrieve previous conversation messages.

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

    // 5. Retrieve semantic RAG context.

    const { context, sources, metadata, hasRelevantContext } =
      await retrieveRelevantContext(userId, message.trim());

    // 6. Save user's message.

    savedUserMessage = await prisma.chatMessage.create({
      data: {
        sessionId: parsedSessionId,
        role: "USER",
        content: message.trim(),
      },
    });

    // 7. Generate response.

    const answer = hasRelevantContext
      ? await generateAIResponse({
          message: message.trim(),
          history,
          context,
        })
      : NO_RELEVANT_CONTEXT_MESSAGE;

    // 8. Save AI response.

    const assistantMessage = await prisma.chatMessage.create({
      data: {
        sessionId: parsedSessionId,
        role: "ASSISTANT",
        content: answer,
      },
    });

    // 9. Automatically generate title from the first message.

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

    // 10. Return response.

    return res.status(200).json({
      success: true,
      message: "AI response generated successfully.",

      data: {
        sessionId: parsedSessionId,
        answer,
        sources,
        retrieval: metadata,
        userMessage: savedUserMessage,
        assistantMessage,
      },
    });
  } catch (error) {
    console.error("AI Controller Error:", error);

    // Remove unanswered user message if response generation fails.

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

// ========================================
// EXPORTS
// ========================================

module.exports = {
  chatWithAI,
};
