const prisma = require("../../config/prisma");
const { generateEmbeddings } = require("./embeddingService");

// ========================================
// DEFAULT CONFIGURATION
// ========================================

const DEFAULT_THRESHOLDS = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8];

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
// VALIDATION
// ========================================

const validateDataset = (dataset) => {
  if (!Array.isArray(dataset) || dataset.length === 0) {
    throw new Error("Threshold evaluation dataset cannot be empty.");
  }

  const ids = new Set();

  for (const item of dataset) {
    if (
      !Number.isSafeInteger(item.id) ||
      item.id <= 0 ||
      typeof item.query !== "string" ||
      !item.query.trim() ||
      typeof item.expectedInScope !== "boolean"
    ) {
      throw new Error(`Invalid threshold evaluation dataset item: ${item.id}`);
    }

    if (ids.has(item.id)) {
      throw new Error(`Duplicate query ID: ${item.id}`);
    }

    ids.add(item.id);
  }

  const inScopeCount = dataset.filter((item) => item.expectedInScope).length;

  const outOfScopeCount = dataset.length - inScopeCount;

  if (inScopeCount === 0 || outOfScopeCount === 0) {
    throw new Error(
      "Dataset must contain both in-scope and out-of-scope queries.",
    );
  }

  return {
    inScopeCount,
    outOfScopeCount,
  };
};

const validateThresholds = (thresholds) => {
  if (!Array.isArray(thresholds) || thresholds.length === 0) {
    throw new Error("Thresholds cannot be empty.");
  }

  const uniqueThresholds = [...new Set(thresholds)];

  for (const threshold of uniqueThresholds) {
    if (
      typeof threshold !== "number" ||
      !Number.isFinite(threshold) ||
      threshold < -1 ||
      threshold > 1
    ) {
      throw new Error(`Invalid similarity threshold: ${threshold}`);
    }
  }

  return uniqueThresholds.sort((a, b) => a - b);
};

// ========================================
// CONFUSION MATRIX
// ========================================

const calculateConfusionMatrix = (results) => {
  let truePositive = 0;
  let trueNegative = 0;
  let falsePositive = 0;
  let falseNegative = 0;

  for (const result of results) {
    const actual = result.expectedInScope;
    const predicted = result.predictedInScope;

    if (actual && predicted) {
      truePositive++;
    } else if (!actual && !predicted) {
      trueNegative++;
    } else if (!actual && predicted) {
      falsePositive++;
    } else if (actual && !predicted) {
      falseNegative++;
    }
  }

  return {
    truePositive,
    trueNegative,
    falsePositive,
    falseNegative,
  };
};

// ========================================
// METRICS
// ========================================

const safeDivide = (numerator, denominator) => {
  return denominator === 0 ? 0 : numerator / denominator;
};

const calculateClassificationMetrics = (matrix) => {
  const { truePositive, trueNegative, falsePositive, falseNegative } = matrix;

  const precision = safeDivide(truePositive, truePositive + falsePositive);

  const recall = safeDivide(truePositive, truePositive + falseNegative);

  const specificity = safeDivide(trueNegative, trueNegative + falsePositive);

  const f1Score = safeDivide(2 * precision * recall, precision + recall);

  const accuracy = safeDivide(
    truePositive + trueNegative,
    truePositive + trueNegative + falsePositive + falseNegative,
  );

  const balancedAccuracy = (recall + specificity) / 2;

  return {
    precision,
    recall,
    specificity,
    f1Score,
    accuracy,
    balancedAccuracy,
  };
};

// ========================================
// EVALUATE ONE THRESHOLD
// ========================================

const evaluateThreshold = (threshold, queryResults) => {
  const results = queryResults.map((item) => ({
    ...item,
    threshold,
    predictedInScope: item.topSimilarityScore >= threshold,
  }));

  const confusionMatrix = calculateConfusionMatrix(results);

  const metrics = calculateClassificationMetrics(confusionMatrix);

  return {
    threshold,
    confusionMatrix,
    metrics,
    results,
  };
};

// ========================================
// RUN THRESHOLD EVALUATION
// ========================================

const runThresholdEvaluation = async ({
  userId,
  dataset,
  thresholds = DEFAULT_THRESHOLDS,
}) => {
  const numericUserId = Number(userId);

  if (!Number.isSafeInteger(numericUserId) || numericUserId <= 0) {
    throw new Error("A valid userId is required.");
  }

  const datasetSummary = validateDataset(dataset);
  const validatedThresholds = validateThresholds(thresholds);

  // 1. Load READY chunks belonging to this user.

  const chunks = await prisma.ragChunk.findMany({
    where: {
      document: {
        is: {
          userId: numericUserId,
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

  // 2. Generate query embeddings once.

  const queries = dataset.map((item) => item.query);

  const queryVectors = await generateEmbeddings(queries, "RETRIEVAL_QUERY");

  if (queryVectors.length !== dataset.length) {
    throw new Error("Incomplete query embedding response.");
  }

  // 3. Calculate maximum similarity for every query.

  const queryResults = [];

  for (let i = 0; i < dataset.length; i++) {
    const item = dataset[i];
    const queryVector = queryVectors[i];

    if (!Array.isArray(queryVector) || queryVector.length === 0) {
      throw new Error(`Invalid query embedding for query ${item.id}.`);
    }

    let topSimilarityScore = -1;
    let topChunk = null;

    for (const chunk of chunks) {
      const similarity = cosineSimilarity(queryVector, chunk.embedding);

      if (similarity > topSimilarityScore) {
        topSimilarityScore = similarity;

        topChunk = {
          chunkId: chunk.id,
          documentId: chunk.documentId,
          chunkIndex: chunk.chunkIndex,
        };
      }
    }

    if (!Number.isFinite(topSimilarityScore) || !topChunk) {
      throw new Error(`Unable to calculate similarity for query ${item.id}.`);
    }

    queryResults.push({
      queryId: item.id,
      query: item.query,
      expectedInScope: item.expectedInScope,
      topSimilarityScore,
      topChunk,
    });
  }

  // 4. Evaluate all thresholds using the same similarity results.

  const experiments = validatedThresholds.map((threshold) =>
    evaluateThreshold(threshold, queryResults),
  );

  // 5. Return report.

  return {
    configuration: {
      userId: numericUserId,
      totalChunks: chunks.length,
      totalQueries: dataset.length,
      inScopeQueries: datasetSummary.inScopeCount,
      outOfScopeQueries: datasetSummary.outOfScopeCount,
      thresholds: validatedThresholds,
      retrievalMethod: "SEMANTIC_COSINE",
      similarityMethod: "MAXIMUM_CHUNK_SIMILARITY",
    },

    experiments: experiments.map((experiment) => ({
      threshold: experiment.threshold,
      confusionMatrix: experiment.confusionMatrix,
      metrics: experiment.metrics,
    })),

    details: queryResults,
  };
};

module.exports = {
  DEFAULT_THRESHOLDS,
  cosineSimilarity,
  calculateConfusionMatrix,
  calculateClassificationMetrics,
  evaluateThreshold,
  runThresholdEvaluation,
};
