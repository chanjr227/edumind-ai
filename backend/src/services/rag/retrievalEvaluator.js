const prisma = require("../../config/prisma");
const { generateEmbeddings } = require("./embeddingService");
const { searchBM25 } = require("./bm25Service");

const {
  evaluateRetrieval,
  calculateAverageMetrics,
} = require("./evaluationService");

const {
  rerankCandidates,
  calculateKeywordScore,
} = require("./rerankingService");

// ========================================
// CONFIGURATION
// ========================================

const SEMANTIC_TOP_K = 20;
const BM25_TOP_K = 20;
const FINAL_TOP_K = 5;

const RRF_CONSTANT = 60;
const INTENT_WEIGHT = 0.1;
const RRF_WEIGHT = 0.9;

const WEIGHTED_RRF_CONFIGS = [
  { name: "A_50_50", semanticWeight: 0.5, bm25Weight: 0.5 },
  { name: "B_60_40", semanticWeight: 0.6, bm25Weight: 0.4 },
  { name: "C_70_30", semanticWeight: 0.7, bm25Weight: 0.3 },
  { name: "D_80_20", semanticWeight: 0.8, bm25Weight: 0.2 },
  { name: "E_90_10", semanticWeight: 0.9, bm25Weight: 0.1 },
  { name: "F_95_05", semanticWeight: 0.95, bm25Weight: 0.05 },
  { name: "G_98_02", semanticWeight: 0.98, bm25Weight: 0.02 },
  { name: "H_100_00", semanticWeight: 1.0, bm25Weight: 0.0 },
];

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
    const a = Number(vectorA[i]);
    const b = Number(vectorB[i]);

    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      return 0;
    }

    dotProduct += a * b;
    magnitudeA += a * a;
    magnitudeB += b * b;
  }

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
};

// ========================================
// PRODUCTION INTENT DETECTION
// Must match aiController.js
// ========================================

const detectProductionIntent = (query) => {
  const normalizedQuery = query.toLowerCase();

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
// LEGACY INTENT DETECTION
// Used only by Weighted RRF experiments
// ========================================

const detectSearchIntent = (query) => {
  const normalizedQuery = query.toLowerCase();

  if (
    /\b(apa itu|pengertian|definisi|jelaskan arti|maksud dari|what is)\b/.test(
      normalizedQuery,
    )
  ) {
    return "DEFINITION";
  }

  if (
    /\b(komponen|bagian|elemen|unsur|struktur|terdiri dari|jenis jenis|jenis-jenis)\b/.test(
      normalizedQuery,
    )
  ) {
    return "COMPONENTS";
  }

  if (
    /\b(contoh|penerapan|implementasi|dalam kehidupan|misalnya|aplikasi|studi kasus)\b/.test(
      normalizedQuery,
    )
  ) {
    return "EXAMPLES";
  }

  if (
    /\b(manfaat|keuntungan|kelebihan|fungsi|kegunaan|benefit|advantages)\b/.test(
      normalizedQuery,
    )
  ) {
    return "BENEFITS";
  }

  return "GENERAL";
};

// ========================================
// LEGACY INTENT SCORING
// Used only by Weighted RRF experiments
// ========================================

const calculateIntentScore = (content, intent) => {
  const normalizedContent = content.toLowerCase();

  const intentKeywords = {
    DEFINITION: [
      "adalah",
      "merupakan",
      "didefinisikan",
      "pengertian",
      "definisi",
      "yaitu",
    ],

    COMPONENTS: [
      "komponen",
      "bagian",
      "elemen",
      "terdiri dari",
      "meliputi",
      "terdapat",
    ],

    EXAMPLES: [
      "contoh",
      "penerapan",
      "implementasi",
      "misalnya",
      "digunakan dalam",
      "aplikasi",
    ],

    BENEFITS: [
      "manfaat",
      "keuntungan",
      "kelebihan",
      "efisiensi",
      "mempermudah",
      "meningkatkan",
    ],

    GENERAL: [],
  };

  const keywords = intentKeywords[intent] || [];

  if (keywords.length === 0) {
    return 0;
  }

  const matchedKeywords = keywords.filter((keyword) =>
    normalizedContent.includes(keyword),
  );

  return matchedKeywords.length / keywords.length;
};

// ========================================
// SEMANTIC RETRIEVAL
// ========================================

const retrieveSemantic = (queryVector, chunks) => {
  return chunks
    .map((chunk) => ({
      id: chunk.id,
      documentId: chunk.documentId,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      semanticScore: cosineSimilarity(queryVector, chunk.embedding),
    }))
    .sort((a, b) => b.semanticScore - a.semanticScore)
    .slice(0, SEMANTIC_TOP_K);
};

// ========================================
// SEMANTIC + KEYWORD RERANKING
// ========================================

const retrieveSemanticKeyword = (query, semanticCandidates) => {
  return semanticCandidates
    .map((chunk) => {
      const keywordScore = calculateKeywordScore(query, chunk.content);

      // Ablation: semantic + keyword, without intent scoring.
      const rerankScore = chunk.semanticScore * 0.75 + keywordScore * 0.15;

      return {
        ...chunk,
        keywordScore,
        intentScore: 0,
        rerankScore,
      };
    })
    .sort(
      (a, b) =>
        b.rerankScore - a.rerankScore || b.semanticScore - a.semanticScore,
    )
    .slice(0, FINAL_TOP_K);
};

// ========================================
// BM25 RETRIEVAL
// ========================================

const retrieveBM25 = (query, chunks) => {
  const documents = chunks.map((chunk) => ({
    id: chunk.id,
    documentId: chunk.documentId,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
  }));

  return searchBM25(query, documents, {
    k1: 1.5,
    b: 0.75,
    limit: BM25_TOP_K,
  });
};

// ========================================
// WEIGHTED HYBRID RETRIEVAL
// ========================================

const retrieveWeightedHybrid = (
  query,
  chunks,
  semanticResults,
  bm25Results,
  weights,
) => {
  const intent = detectSearchIntent(query);

  const { semanticWeight, bm25Weight } = weights;

  const semanticRankMap = new Map(
    semanticResults.map((chunk, index) => [chunk.id, index + 1]),
  );

  const bm25RankMap = new Map(
    bm25Results.map((chunk, index) => [chunk.id, index + 1]),
  );

  const candidateIds = new Set([
    ...semanticRankMap.keys(),
    ...bm25RankMap.keys(),
  ]);

  const chunkMap = new Map(chunks.map((chunk) => [chunk.id, chunk]));

  const fusedResults = [...candidateIds]
    .map((chunkId) => {
      const chunk = chunkMap.get(chunkId);

      if (!chunk) {
        return null;
      }

      const semanticRank = semanticRankMap.get(chunkId) || null;
      const bm25Rank = bm25RankMap.get(chunkId) || null;

      const semanticRRF = semanticRank
        ? semanticWeight / (RRF_CONSTANT + semanticRank)
        : 0;

      const bm25RRF = bm25Rank ? bm25Weight / (RRF_CONSTANT + bm25Rank) : 0;

      const rrfScore = semanticRRF + bm25RRF;

      const intentScore = calculateIntentScore(chunk.content, intent);

      return {
        id: chunk.id,
        semanticRank,
        bm25Rank,
        semanticRRF,
        bm25RRF,
        rrfScore,
        intentScore,
      };
    })
    .filter(Boolean);

  const maxRRFScore = Math.max(
    ...fusedResults.map((chunk) => chunk.rrfScore),
    0,
  );

  return fusedResults
    .map((chunk) => {
      const normalizedRRFScore =
        maxRRFScore > 0 ? chunk.rrfScore / maxRRFScore : 0;

      const rerankScore =
        normalizedRRFScore * RRF_WEIGHT + chunk.intentScore * INTENT_WEIGHT;

      return {
        ...chunk,
        normalizedRRFScore,
        rerankScore,
      };
    })
    .sort((a, b) => b.rerankScore - a.rerankScore)
    .slice(0, FINAL_TOP_K);
};

// ========================================
// EVALUATE ONE RETRIEVAL METHOD
// ========================================

const evaluateMethod = (dataset, retrievalResults) => {
  const results = dataset.map((item) => {
    const retrievedIds = (retrievalResults.get(item.id) || []).slice(
      0,
      FINAL_TOP_K,
    );

    const metrics = evaluateRetrieval({
      retrievedIds,
      relevantIds: item.relevantChunkIds,
      k: FINAL_TOP_K,
    });

    return {
      queryId: item.id,
      query: item.query,
      retrievedIds,
      relevantIds: item.relevantChunkIds,
      ...metrics,
    };
  });

  return {
    metrics: calculateAverageMetrics(results),
    results,
  };
};

// ========================================
// METRIC ACCESSOR
// ========================================

const getMetricValue = (metrics, possibleKeys) => {
  for (const key of possibleKeys) {
    if (typeof metrics[key] === "number") {
      return metrics[key];
    }
  }

  return 0;
};

// ========================================
// SELECT BEST WEIGHTED CONFIGURATION
// Primary: MAP@5
// Tie-breakers: MRR@5, Recall@5, Precision@5
// ========================================

const selectBestExperiment = (experiments) => {
  if (!Array.isArray(experiments) || experiments.length === 0) {
    return null;
  }

  const getRankingValues = (experiment) => {
    const metrics = experiment.metrics || {};

    return [
      getMetricValue(metrics, [
        "averagePrecisionAtK",
        "mapAtK",
        "mapAt5",
        "map",
        "MAP",
      ]),

      getMetricValue(metrics, ["mrr", "mrrAtK", "mrrAt5", "MRR"]),

      getMetricValue(metrics, ["recallAtK", "recallAt5", "recall"]),

      getMetricValue(metrics, ["precisionAtK", "precisionAt5", "precision"]),
    ];
  };

  return [...experiments].sort((a, b) => {
    const metricsA = getRankingValues(a);
    const metricsB = getRankingValues(b);

    for (let i = 0; i < metricsA.length; i++) {
      if (metricsA[i] !== metricsB[i]) {
        return metricsB[i] - metricsA[i];
      }
    }

    return 0;
  })[0];
};

// ========================================
// RUN RETRIEVAL EVALUATION
// ========================================

const runRetrievalEvaluation = async ({ userId, dataset }) => {
  if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) {
    throw new Error("A valid userId is required.");
  }

  if (!Array.isArray(dataset) || dataset.length === 0) {
    throw new Error("Evaluation dataset cannot be empty.");
  }

  // 1. Validate evaluation dataset.

  for (const item of dataset) {
    if (
      !item.query ||
      typeof item.query !== "string" ||
      !Array.isArray(item.relevantChunkIds) ||
      item.relevantChunkIds.length === 0
    ) {
      throw new Error(`Invalid evaluation dataset item: ${item.id}`);
    }

    if (
      !item.relevantChunkIds.every((id) => Number.isSafeInteger(id) && id > 0)
    ) {
      throw new Error(`Invalid relevant chunk IDs for query ${item.id}.`);
    }
  }

  // 2. Load READY chunks belonging to this user.

  const chunks = await prisma.ragChunk.findMany({
    where: {
      document: {
        is: {
          userId: Number(userId),
          status: "READY",
        },
      },
    },
    select: {
      id: true,
      documentId: true,
      chunkIndex: true,
      content: true,
      embedding: true,
    },
  });

  if (chunks.length === 0) {
    throw new Error("No READY document chunks found for this user.");
  }

  // 3. Validate ground-truth chunk IDs.

  const availableChunkIds = new Set(chunks.map((chunk) => chunk.id));

  for (const item of dataset) {
    const missingIds = item.relevantChunkIds.filter(
      (id) => !availableChunkIds.has(id),
    );

    if (missingIds.length > 0) {
      throw new Error(
        `Query ${item.id} references unavailable chunk IDs: ${missingIds.join(", ")}`,
      );
    }
  }

  // 4. Generate query embeddings once.

  const queries = dataset.map((item) => item.query);

  const queryVectors = await generateEmbeddings(queries, "RETRIEVAL_QUERY");

  if (queryVectors.length !== dataset.length) {
    throw new Error("Incomplete query embedding response.");
  }

  // 5. Prepare retrieval result containers.

  const semanticResultsMap = new Map();
  const semanticKeywordResultsMap = new Map();
  const semanticIntentResultsMap = new Map();
  const bm25ResultsMap = new Map();

  const weightedResultsMaps = new Map(
    WEIGHTED_RRF_CONFIGS.map((config) => [config.name, new Map()]),
  );

  // 6. Retrieve every query.

  for (let i = 0; i < dataset.length; i++) {
    const item = dataset[i];
    const queryVector = queryVectors[i];

    if (!Array.isArray(queryVector) || queryVector.length === 0) {
      throw new Error(`Invalid query embedding for query ${item.id}.`);
    }

    // ------------------------------------
    // A. Semantic baseline
    // ------------------------------------

    const semantic = retrieveSemantic(queryVector, chunks);

    semanticResultsMap.set(
      item.id,
      semantic.map((chunk) => chunk.id),
    );

    // ------------------------------------
    // B. Semantic + Intent-Aware Reranking
    // ------------------------------------

    const productionIntent = detectProductionIntent(item.query);

    const semanticIntent = rerankCandidates(
      semantic,
      item.query,
      productionIntent,
    ).slice(0, FINAL_TOP_K);

    semanticIntentResultsMap.set(
      item.id,
      semanticIntent.map((chunk) => chunk.id),
    );

    // ------------------------------------
    // C. Semantic + Keyword Reranking
    // ------------------------------------

    const semanticKeyword = retrieveSemanticKeyword(item.query, semantic);

    semanticKeywordResultsMap.set(
      item.id,
      semanticKeyword.map((chunk) => chunk.id),
    );

    // ------------------------------------
    // D. BM25 baseline
    // ------------------------------------

    const bm25 = retrieveBM25(item.query, chunks);

    bm25ResultsMap.set(
      item.id,
      bm25.map((chunk) => chunk.id),
    );

    // ------------------------------------
    // E. Weighted RRF experiments
    // ------------------------------------

    for (const config of WEIGHTED_RRF_CONFIGS) {
      const hybrid = retrieveWeightedHybrid(
        item.query,
        chunks,
        semantic,
        bm25,
        config,
      );

      weightedResultsMaps.get(config.name).set(
        item.id,
        hybrid.map((chunk) => chunk.id),
      );
    }
  }

  // 7. Evaluate baseline methods.

  const semanticEvaluation = evaluateMethod(dataset, semanticResultsMap);

  const semanticKeywordEvaluation = evaluateMethod(
    dataset,
    semanticKeywordResultsMap,
  );

  const semanticIntentEvaluation = evaluateMethod(
    dataset,
    semanticIntentResultsMap,
  );

  const bm25Evaluation = evaluateMethod(dataset, bm25ResultsMap);

  // 8. Evaluate all Weighted RRF configurations.

  const weightedExperiments = WEIGHTED_RRF_CONFIGS.map((config) => {
    const evaluation = evaluateMethod(
      dataset,
      weightedResultsMaps.get(config.name),
    );

    return {
      name: config.name,

      weights: {
        semantic: config.semanticWeight,
        bm25: config.bm25Weight,
      },

      metrics: evaluation.metrics,
      results: evaluation.results,
    };
  });

  // 9. Select the best Weighted RRF configuration.

  const bestExperiment = selectBestExperiment(weightedExperiments);

  const baselineHybrid = weightedExperiments.find(
    (experiment) => experiment.name === "A_50_50",
  );

  // 10. Return evaluation report.

  return {
    configuration: {
      totalChunks: chunks.length,
      totalQueries: dataset.length,

      semanticTopK: SEMANTIC_TOP_K,
      bm25TopK: BM25_TOP_K,
      finalTopK: FINAL_TOP_K,

      rrfConstant: RRF_CONSTANT,
      rrfWeight: RRF_WEIGHT,
      intentWeight: INTENT_WEIGHT,

      weightedRRFExperiments: WEIGHTED_RRF_CONFIGS.length,

      selectionMetric: "MAP@5",

      rerankingWeights: {
        semantic: 0.75,
        keyword: 0.15,
        intent: 0.1,
      },
    },

    // All five approaches are compared here.

    comparison: {
      semantic: semanticEvaluation.metrics,

      semanticKeyword: semanticKeywordEvaluation.metrics,

      semanticIntent: semanticIntentEvaluation.metrics,

      bm25: bm25Evaluation.metrics,

      hybrid: baselineHybrid.metrics,
    },

    // Eight Weighted RRF experiments.

    weightedExperiments,

    // Best Weighted RRF configuration.

    bestWeightedHybrid: bestExperiment
      ? {
          name: bestExperiment.name,
          weights: bestExperiment.weights,
          metrics: bestExperiment.metrics,
        }
      : null,

    // Per-query retrieval results.

    details: {
      semantic: semanticEvaluation.results,

      semanticKeyword: semanticKeywordEvaluation.results,

      semanticIntent: semanticIntentEvaluation.results,

      bm25: bm25Evaluation.results,

      hybrid: baselineHybrid.results,
    },
  };
};

module.exports = {
  runRetrievalEvaluation,
};
