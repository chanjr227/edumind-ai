const { generateEmbeddings } = require("./embeddingService");
const { searchBM25 } = require("./bm25Service");
const { optimizeContext } = require("./contextOptimizer");

const {
  calculateKeywordScore,
  calculateIntentScore,
} = require("./rerankingService");

// ========================================
// CONFIGURATION
// ========================================

const DEFAULT_SEMANTIC_TOP_K = 20;
const DEFAULT_BM25_TOP_K = 20;
const DEFAULT_FINAL_TOP_K = 5;
const DEFAULT_RRF_K = 60;

const DEFAULT_TOKEN_BUDGET = 3000;
const DEFAULT_EXPANSION_LIMIT = 2;

// ========================================
// INTENT DETECTION
// ========================================

const detectSearchIntent = (query) => {
  const normalizedQuery = query.toLowerCase().replace(/\s+/g, " ").trim();

  if (
    /\b(perbedaan|beda antara|bandingkan|dibandingkan|perbandingan|persamaan dan perbedaan|lebih baik|mana yang lebih)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "COMPARISON";
  }

  if (
    /\b(apa itu|apa yang dimaksud|pengertian|definisi|arti dari|maksud dari|jelaskan arti|what is)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "DEFINITION";
  }

  if (
    /\b(fungsi|kegunaan|peran|digunakan untuk|bertugas untuk|berfungsi sebagai)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "FUNCTION";
  }

  if (
    /\b(contoh|penerapan|implementasi|dalam kehidupan|misalnya|aplikasi|studi kasus)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "EXAMPLES";
  }

  if (
    /\b(komponen|bagian|elemen|unsur|struktur|terdiri dari|jenis jenis|jenis-jenis)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "COMPONENTS";
  }

  if (
    /\b(manfaat|keuntungan|kelebihan|benefit|advantages|dampak positif)\b/i.test(
      normalizedQuery,
    )
  ) {
    return "BENEFITS";
  }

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
// COSINE SIMILARITY
// ========================================

const cosineSimilarity = (vectorA, vectorB) => {
  if (
    !Array.isArray(vectorA) ||
    !Array.isArray(vectorB) ||
    vectorA.length === 0 ||
    vectorA.length !== vectorB.length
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

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
};

// ========================================
// HYBRID RETRIEVAL
// ========================================

const retrieveHybridContext = async (chunks, query, options = {}) => {
  const {
    semanticTopK = DEFAULT_SEMANTIC_TOP_K,
    bm25TopK = DEFAULT_BM25_TOP_K,
    finalTopK = DEFAULT_FINAL_TOP_K,
    rrfK = DEFAULT_RRF_K,
    tokenBudget = DEFAULT_TOKEN_BUDGET,
    expansionLimit = DEFAULT_EXPANSION_LIMIT,
  } = options;

  if (!Array.isArray(chunks)) {
    throw new Error("Chunks must be an array.");
  }

  if (typeof query !== "string" || !query.trim()) {
    throw new Error("A valid retrieval query is required.");
  }

  const cleanQuery = query.trim();
  const intent = detectSearchIntent(cleanQuery);

  const emptyResult = {
    intent,
    totalChunks: chunks.length,
    semanticCandidates: [],
    bm25Candidates: [],
    candidates: [],
    rankedResults: [],
    optimizedContext: null,
    retrievalMethod: "HYBRID_BM25_RRF",
    fusionMethod: "RECIPROCAL_RANK_FUSION",
    rankingMethod: "RRF_INTENT_AWARE_RERANKING",
  };

  if (chunks.length === 0) {
    return emptyResult;
  }

  // 1. Generate query embedding.

  const queryEmbeddings = await generateEmbeddings(
    [cleanQuery],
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

  // 2. Dense retrieval.

  const scoredChunks = chunks.map((chunk) => {
    const semanticScore = cosineSimilarity(queryVector, chunk.embedding);

    return {
      id: chunk.id,
      chunkId: chunk.id,
      documentId: chunk.documentId ?? chunk.document?.id,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      document: chunk.document,
      semanticScore,
      score: semanticScore,
    };
  });

  const semanticCandidates = scoredChunks
    .filter((chunk) => chunk.semanticScore > 0)
    .sort((a, b) => b.semanticScore - a.semanticScore)
    .slice(0, semanticTopK);

  const semanticRankMap = new Map(
    semanticCandidates.map((chunk, index) => [chunk.chunkId, index + 1]),
  );

  // 3. Sparse retrieval using BM25.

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
      limit: bm25TopK,
    },
  );

  const bm25RankMap = new Map(
    bm25Candidates.map((chunk, index) => [chunk.id, index + 1]),
  );

  const bm25ScoreMap = new Map(
    bm25Candidates.map((chunk) => [chunk.id, chunk.bm25Score]),
  );

  // 4. Reciprocal Rank Fusion.

  const candidateIds = new Set([
    ...semanticRankMap.keys(),
    ...bm25RankMap.keys(),
  ]);

  const chunkMap = new Map(scoredChunks.map((chunk) => [chunk.chunkId, chunk]));

  const candidates = [...candidateIds].map((chunkId) => {
    const chunk = chunkMap.get(chunkId);

    const semanticRank = semanticRankMap.get(chunkId) ?? null;

    const bm25Rank = bm25RankMap.get(chunkId) ?? null;

    const semanticRRF = semanticRank ? 1 / (rrfK + semanticRank) : 0;

    const bm25RRF = bm25Rank ? 1 / (rrfK + bm25Rank) : 0;

    return {
      ...chunk,
      semanticRank,
      bm25Rank,
      bm25Score: bm25ScoreMap.get(chunkId) ?? 0,
      rrfScore: semanticRRF + bm25RRF,
    };
  });

  if (candidates.length === 0) {
    return {
      ...emptyResult,
      semanticCandidates,
      bm25Candidates,
    };
  }

  // 5. Normalize RRF scores.

  const maxRRFScore = Math.max(...candidates.map((chunk) => chunk.rrfScore), 0);

  // 6. Intent-aware reranking.

  const rankedResults = candidates
    .map((chunk) => {
      const normalizedRRFScore =
        maxRRFScore > 0 ? chunk.rrfScore / maxRRFScore : 0;

      const keywordScore = calculateKeywordScore(cleanQuery, chunk.content);

      const intentScore = calculateIntentScore(chunk.content, intent);

      const rerankScore = normalizedRRFScore * 0.9 + intentScore * 0.1;

      return {
        ...chunk,
        normalizedRRFScore,
        keywordScore,
        intentScore,
        rerankScore,
      };
    })
    .sort((a, b) => {
      if (b.rerankScore !== a.rerankScore) {
        return b.rerankScore - a.rerankScore;
      }

      return b.semanticScore - a.semanticScore;
    })
    .slice(0, finalTopK)
    .map((chunk, index) => ({
      ...chunk,
      relevanceRank: index + 1,
    }));

  // 7. Optimize context and expand adjacent chunks.

  const allChunks = chunks.map((chunk) => ({
    id: chunk.id,
    documentId: chunk.documentId ?? chunk.document?.id,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    document: chunk.document,
  }));

  const optimizedContext =
    rankedResults.length > 0
      ? optimizeContext(rankedResults, allChunks, {
          intent,
          tokenBudget,
          maxTopK: finalTopK,
          expansionLimit,
        })
      : null;

  return {
    intent,
    totalChunks: chunks.length,
    semanticCandidates,
    bm25Candidates,
    candidates,
    rankedResults,
    optimizedContext,
    retrievalMethod: "HYBRID_BM25_RRF",
    fusionMethod: "RECIPROCAL_RANK_FUSION",
    rankingMethod: "RRF_INTENT_AWARE_RERANKING",
  };
};

// ========================================
// EXPORTS
// ========================================

module.exports = {
  detectSearchIntent,
  cosineSimilarity,
  retrieveHybridContext,
};
