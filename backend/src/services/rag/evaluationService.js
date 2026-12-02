// ========================================
// RETRIEVAL EVALUATION SERVICE
// ========================================

// Remove duplicate IDs while preserving result order.
const uniqueIds = (ids = []) => [...new Set(ids)];

// Validate K value.
const validateK = (k) => {
  if (!Number.isInteger(k) || k <= 0) {
    throw new Error("K must be a positive integer.");
  }
};

// Precision@K
// Number of relevant retrieved results divided by K.
const precisionAtK = (retrievedIds, relevantIds, k = 5) => {
  validateK(k);

  const retrieved = uniqueIds(retrievedIds).slice(0, k);
  const relevant = new Set(uniqueIds(relevantIds));

  const relevantRetrieved = retrieved.filter((id) => relevant.has(id)).length;

  return relevantRetrieved / k;
};

// Recall@K
// Number of relevant retrieved results divided by
// the total number of known relevant documents.
const recallAtK = (retrievedIds, relevantIds, k = 5) => {
  validateK(k);

  const retrieved = uniqueIds(retrievedIds).slice(0, k);
  const relevant = new Set(uniqueIds(relevantIds));

  if (relevant.size === 0) {
    return 0;
  }

  const relevantRetrieved = retrieved.filter((id) => relevant.has(id)).length;

  return relevantRetrieved / relevant.size;
};

// Reciprocal Rank
// Reciprocal of the position of the first relevant result.
const reciprocalRank = (retrievedIds, relevantIds) => {
  const retrieved = uniqueIds(retrievedIds);
  const relevant = new Set(uniqueIds(relevantIds));

  const firstRelevantIndex = retrieved.findIndex((id) => relevant.has(id));

  if (firstRelevantIndex === -1) {
    return 0;
  }

  return 1 / (firstRelevantIndex + 1);
};

// Average Precision@K
const averagePrecisionAtK = (retrievedIds, relevantIds, k = 5) => {
  validateK(k);

  const retrieved = uniqueIds(retrievedIds).slice(0, k);
  const relevant = new Set(uniqueIds(relevantIds));

  if (relevant.size === 0) {
    return 0;
  }

  let relevantCount = 0;
  let precisionSum = 0;

  retrieved.forEach((id, index) => {
    if (relevant.has(id)) {
      relevantCount += 1;

      const precision = relevantCount / (index + 1);
      precisionSum += precision;
    }
  });

  const denominator = Math.min(relevant.size, k);

  return denominator === 0 ? 0 : precisionSum / denominator;
};

// Evaluate one retrieval query.
const evaluateRetrieval = ({ retrievedIds = [], relevantIds = [], k = 5 }) => {
  return {
    precisionAtK: precisionAtK(retrievedIds, relevantIds, k),

    recallAtK: recallAtK(retrievedIds, relevantIds, k),

    reciprocalRank: reciprocalRank(retrievedIds, relevantIds),

    averagePrecisionAtK: averagePrecisionAtK(retrievedIds, relevantIds, k),

    retrievedCount: uniqueIds(retrievedIds).length,
    relevantCount: uniqueIds(relevantIds).length,
  };
};

// Mean Reciprocal Rank across multiple queries.
const meanReciprocalRank = (evaluations = []) => {
  if (!evaluations.length) {
    return 0;
  }

  const total = evaluations.reduce((sum, item) => sum + item.reciprocalRank, 0);

  return total / evaluations.length;
};

// Calculate average metrics across queries.
const calculateAverageMetrics = (evaluations = []) => {
  if (!evaluations.length) {
    return {
      precisionAtK: 0,
      recallAtK: 0,
      mrr: 0,
      averagePrecisionAtK: 0,
    };
  }

  const average = (key) =>
    evaluations.reduce((sum, item) => sum + item[key], 0) / evaluations.length;

  return {
    precisionAtK: average("precisionAtK"),
    recallAtK: average("recallAtK"),
    mrr: meanReciprocalRank(evaluations),
    averagePrecisionAtK: average("averagePrecisionAtK"),
  };
};

// Evaluate a complete dataset using a retrieval function.
// retrievalFn receives each dataset item and returns an array
// of retrieved chunk IDs in ranked order.
const evaluateDataset = async (dataset, retrievalFn, k = 5) => {
  if (!Array.isArray(dataset)) {
    throw new Error("Dataset must be an array.");
  }

  if (typeof retrievalFn !== "function") {
    throw new Error("retrievalFn must be a function.");
  }

  validateK(k);

  const results = [];

  for (const item of dataset) {
    const retrievedIds = await retrievalFn(item);

    const metrics = evaluateRetrieval({
      retrievedIds,
      relevantIds: item.relevantChunkIds,
      k,
    });

    results.push({
      queryId: item.id,
      query: item.query,
      intent: item.intent,
      ...metrics,
    });
  }

  return {
    totalQueries: results.length,
    k,
    metrics: calculateAverageMetrics(results),
    results,
  };
};

module.exports = {
  precisionAtK,
  recallAtK,
  reciprocalRank,
  meanReciprocalRank,
  averagePrecisionAtK,
  evaluateRetrieval,
  calculateAverageMetrics,
  evaluateDataset,
};
