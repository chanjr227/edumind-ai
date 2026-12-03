const prisma = require("../config/prisma");
const {
  generateAIResponse,
  extractSourceLabels,
} = require("../services/aiService");

const {
  detectSearchIntent,
  retrieveHybridContext,
} = require("../services/rag/retrievalService");

// ========================================
// CONFIGURATION
// ========================================

const FINAL_TOP_K = 5;

const CONTEXT_TOKEN_BUDGET = 3000;
const CONTEXT_EXPANSION_LIMIT = 1;
const PDF_RELEVANCE_THRESHOLD = 0.65;

// ========================================
// HYBRID RETRIEVAL DIAGNOSTICS
// ========================================

const buildRetrievalDiagnostics = (
  semanticCandidates = [],
  rankedResults = [],
  passedThreshold = false,
) => ({
  topSimilarityScore: semanticCandidates[0]?.semanticScore ?? 0,

  topCandidates: semanticCandidates.slice(0, 5).map((chunk) => ({
    chunkId: chunk.chunkId,
    chunkIndex: chunk.chunkIndex,

    similarityScore:
      typeof chunk.semanticScore === "number"
        ? Number(chunk.semanticScore.toFixed(4))
        : 0,
  })),

  rerankedCandidates: rankedResults.slice(0, 5).map((chunk) => ({
    chunkId: chunk.chunkId,
    chunkIndex: chunk.chunkIndex,

    semanticScore:
      typeof chunk.semanticScore === "number"
        ? Number(chunk.semanticScore.toFixed(4))
        : 0,

    keywordScore:
      typeof chunk.keywordScore === "number"
        ? Number(chunk.keywordScore.toFixed(4))
        : 0,

    intentScore: chunk.intentScore ?? 0,

    rrfScore:
      typeof chunk.rrfScore === "number"
        ? Number(chunk.rrfScore.toFixed(6))
        : 0,

    normalizedRRFScore:
      typeof chunk.normalizedRRFScore === "number"
        ? Number(chunk.normalizedRRFScore.toFixed(4))
        : 0,

    rerankScore:
      typeof chunk.rerankScore === "number"
        ? Number(chunk.rerankScore.toFixed(4))
        : 0,

    relevanceRank: chunk.relevanceRank,
  })),

  // RRF does not use the previous cosine threshold of 0.65.
  relevanceThreshold: PDF_RELEVANCE_THRESHOLD,

  passedThreshold,
});

// ========================================
// RETRIEVE RELEVANT PDF CONTEXT
// SHARED HYBRID RAG RETRIEVAL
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
        searchMode: "HYBRID_BM25_RRF",
        detectedIntent: intent,

        totalChunks: 0,
        semanticCandidates: 0,
        bm25Candidates: 0,
        relevantCandidates: 0,
        totalCandidates: 0,

        retrievalMethod: "HYBRID_BM25_RRF",
        fusionMethod: "RECIPROCAL_RANK_FUSION",
        rankingMethod: "RRF_INTENT_AWARE_RERANKING",

        retrievalDiagnostics: buildRetrievalDiagnostics([], [], false),

        contextOptimization: null,
      },
    };
  }

  // 4. Execute the shared hybrid retrieval pipeline.

  const retrieval = await retrieveHybridContext(chunks, message, {
    semanticTopK: 20,
    bm25TopK: 20,
    finalTopK: FINAL_TOP_K,

    tokenBudget: CONTEXT_TOKEN_BUDGET,

    // Preserve the existing AI Assistant expansion behavior.
    expansionLimit: CONTEXT_EXPANSION_LIMIT,
  });

  const {
    intent: detectedIntent,
    semanticCandidates,
    bm25Candidates,
    candidates,
    rankedResults,
    optimizedContext,
    retrievalMethod,
    fusionMethod,
    rankingMethod,
  } = retrieval;

  const topSimilarityScore =
    typeof semanticCandidates[0]?.semanticScore === "number"
      ? semanticCandidates[0].semanticScore
      : 0;

  // 5. Build retrieval diagnostics.

  const retrievalDiagnostics = buildRetrievalDiagnostics(
    semanticCandidates,
    rankedResults,
    topSimilarityScore >= PDF_RELEVANCE_THRESHOLD,
  );

  // 6. Handle queries below the PDF relevance threshold.
  if (
    !optimizedContext ||
    rankedResults.length === 0 ||
    topSimilarityScore < PDF_RELEVANCE_THRESHOLD
  ) {
    return {
      context: "",
      sources: [],
      hasRelevantContext: false,

      metadata: {
        searchMode: retrievalMethod,
        detectedIntent: detectedIntent ?? intent,

        totalChunks: chunks.length,

        semanticCandidates: semanticCandidates.length,
        bm25Candidates: bm25Candidates.length,

        relevantCandidates: candidates.length,
        totalCandidates: rankedResults.length,

        retrievalMethod,
        fusionMethod,
        rankingMethod,

        retrievalDiagnostics,

        contextOptimization: null,
      },
    };
  }

  // 7. Extract optimized chunks.

  const selectedChunks = optimizedContext.chunks;

  // 8. Build source attribution.

  const sources = selectedChunks.map((chunk, index) => ({
    sourceNumber: index + 1,

    documentId: chunk.document?.id ?? chunk.documentId,
    documentName: chunk.document?.originalName ?? "Unknown document",

    chunkId: chunk.id,
    chunkIndex: chunk.chunkIndex,

    sourceRole: chunk.sourceRole ?? "PRIMARY",
    parentChunkId: chunk.parentChunkId || null,

    // Preserve the original score field for frontend compatibility.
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

    rrfScore:
      typeof chunk.rrfScore === "number"
        ? Number(chunk.rrfScore.toFixed(6))
        : null,

    normalizedRRFScore:
      typeof chunk.normalizedRRFScore === "number"
        ? Number(chunk.normalizedRRFScore.toFixed(4))
        : null,

    bm25Score:
      typeof chunk.bm25Score === "number"
        ? Number(chunk.bm25Score.toFixed(4))
        : null,

    semanticRank: chunk.semanticRank ?? null,
    bm25Rank: chunk.bm25Rank ?? null,
    relevanceRank: chunk.relevanceRank ?? null,
  }));

  // 9. Build context for Gemini.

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

  // 10. Return retrieval results and metadata.

  return {
    context,
    sources,
    hasRelevantContext: selectedChunks.length > 0,

    metadata: {
      searchMode: retrievalMethod,
      detectedIntent: detectedIntent ?? intent,

      totalChunks: chunks.length,

      semanticCandidates: semanticCandidates.length,
      bm25Candidates: bm25Candidates.length,

      relevantCandidates: candidates.length,
      totalCandidates: rankedResults.length,

      retrievalMethod,
      fusionMethod,
      rankingMethod,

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

    // 5. Retrieve hybrid RAG context.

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

    const answer = await generateAIResponse({
      message: message.trim(),
      history,
      context: hasRelevantContext ? context : "",
    });

    // Only show PDF references that are explicitly cited in the final answer.
    const citedSourceLabels = extractSourceLabels(answer);
    const citedSourceNumbers = new Set(citedSourceLabels);
    const displayedSources = citedSourceLabels.length > 0
      ? sources.filter((source) => citedSourceNumbers.has(source.sourceNumber))
      : [];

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
        sources: displayedSources,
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
