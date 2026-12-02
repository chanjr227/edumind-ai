require("dotenv").config();

const prisma = require("../config/prisma");
const evaluationDataset = require("../services/rag/evaluationDataset");

const { generateEmbeddings } = require("../services/rag/embeddingService");
const { rerankCandidates } = require("../services/rag/rerankingService");

const { optimizeContext } = require("../services/rag/contextOptimizer");

// ========================================
// CONFIGURATION
// ========================================

const USER_ID = Number(process.env.EVALUATION_USER_ID);

const SEMANTIC_TOP_K = 20;
const FINAL_TOP_K = 5;
const MIN_SIMILARITY_THRESHOLD = 0.65;
const TOKEN_BUDGET = 3000;

const SCENARIOS = [
  { name: "A - WITHOUT EXPANSION", expansionLimit: 0 },
  { name: "B - EXPANSION 1", expansionLimit: 1 },
  { name: "C - EXPANSION 2", expansionLimit: 2 },
];

// ========================================
// VALIDATION
// ========================================

if (!Number.isSafeInteger(USER_ID) || USER_ID <= 0) {
  throw new Error("EVALUATION_USER_ID must be a valid positive integer.");
}

if (!Array.isArray(evaluationDataset) || evaluationDataset.length === 0) {
  throw new Error("Evaluation dataset is empty.");
}

// ========================================
// COSINE SIMILARITY
// ========================================

const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return 0;
  }

  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    magnitudeA += a[i] ** 2;
    magnitudeB += b[i] ** 2;
  }

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
};

// ========================================
// METRIC CALCULATION
// ========================================

const calculateMetrics = (selectedChunks, relevantChunkIds) => {
  const selectedIds = new Set(selectedChunks.map((chunk) => chunk.id));
  const relevantIds = new Set(relevantChunkIds);

  let truePositive = 0;

  for (const id of selectedIds) {
    if (relevantIds.has(id)) {
      truePositive++;
    }
  }

  const precision = selectedIds.size > 0 ? truePositive / selectedIds.size : 0;

  const recall = relevantIds.size > 0 ? truePositive / relevantIds.size : 0;

  const f1 =
    precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : 0;

  return {
    precision,
    recall,
    f1,
    truePositive,
    selectedCount: selectedIds.size,
    relevantCount: relevantIds.size,
  };
};

const average = (values) => {
  if (values.length === 0) return 0;

  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const formatPercent = (value) => `${(value * 100).toFixed(2)}%`;

// ========================================
// RETRIEVAL
// ========================================

const retrieveCandidates = (chunks, query, queryEmbedding, intent) => {
  const semanticCandidates = chunks
    .map((chunk) => ({
      ...chunk,
      semanticScore: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .sort((a, b) => b.semanticScore - a.semanticScore)
    .slice(0, SEMANTIC_TOP_K);

  const thresholdCandidates = semanticCandidates.filter(
    (chunk) => chunk.semanticScore >= MIN_SIMILARITY_THRESHOLD,
  );

  const reranked = rerankCandidates(thresholdCandidates, query, intent);

  return reranked.slice(0, FINAL_TOP_K);
};

// ========================================
// SCENARIO EVALUATION
// ========================================

const evaluateScenario = (rankedChunks, allChunks, item, scenario) => {
  const result = optimizeContext(rankedChunks, allChunks, {
    intent: item.intent,
    tokenBudget: TOKEN_BUDGET,
    maxTopK: FINAL_TOP_K,
    expansionLimit: scenario.expansionLimit,
  });

  const primaryChunks = result.chunks.filter(
    (chunk) => chunk.sourceRole === "PRIMARY",
  );

  const adjacentChunks = result.chunks.filter(
    (chunk) => chunk.sourceRole === "ADJACENT",
  );

  const primaryMetrics = calculateMetrics(primaryChunks, item.relevantChunkIds);

  const contextMetrics = calculateMetrics(result.chunks, item.relevantChunkIds);

  return {
    queryId: item.id,
    intent: item.intent,

    primaryChunks,
    adjacentChunks,
    selectedChunks: result.chunks,

    primaryMetrics,
    contextMetrics,

    totalTokens: result.totalTokens,
    remainingTokens: result.remainingTokens,
  };
};

// ========================================
// AGGREGATE RESULTS
// ========================================

const summarizeScenario = (results) => ({
  queryCount: results.length,

  primaryPrecision: average(
    results.map((item) => item.primaryMetrics.precision),
  ),

  primaryRecall: average(results.map((item) => item.primaryMetrics.recall)),

  contextPrecision: average(
    results.map((item) => item.contextMetrics.precision),
  ),

  contextRecall: average(results.map((item) => item.contextMetrics.recall)),

  contextF1: average(results.map((item) => item.contextMetrics.f1)),

  averagePrimaryChunks: average(
    results.map((item) => item.primaryChunks.length),
  ),

  averageAdjacentChunks: average(
    results.map((item) => item.adjacentChunks.length),
  ),

  averageSelectedChunks: average(
    results.map((item) => item.selectedChunks.length),
  ),

  averageTokens: average(results.map((item) => item.totalTokens)),
});

// ========================================
// MAIN
// ========================================

const runEvaluation = async () => {
  try {
    console.log("========================================");
    console.log("EDUMIND AI - ADJACENT EXPANSION EVALUATION");
    console.log("========================================");

    console.log(`User ID: ${USER_ID}`);
    console.log(`Dataset: ${evaluationDataset.length} queries`);
    console.log(`Threshold: ${MIN_SIMILARITY_THRESHOLD}`);
    console.log(`Semantic Top-K: ${SEMANTIC_TOP_K}`);
    console.log(`Final Top-K: ${FINAL_TOP_K}`);
    console.log(`Token Budget: ${TOKEN_BUDGET}`);

    // ========================================
    // LOAD USER CHUNKS
    // ========================================

    const allChunks = await prisma.ragChunk.findMany({
      where: {
        document: {
          is: {
            userId: USER_ID,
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
      orderBy: [{ documentId: "asc" }, { chunkIndex: "asc" }],
    });

    if (allChunks.length === 0) {
      throw new Error("No READY chunks found for this user.");
    }

    console.log(`\nTotal available chunks: ${allChunks.length}`);

    // ========================================
    // GENERATE QUERY EMBEDDINGS
    // ========================================

    const queries = evaluationDataset.map((item) => item.query);

    console.log("\nGenerating query embeddings...");

    const queryEmbeddings = await generateEmbeddings(
      queries,
      "RETRIEVAL_QUERY",
    );

    if (queryEmbeddings.length !== evaluationDataset.length) {
      throw new Error("Incomplete query embeddings.");
    }

    // ========================================
    // PREPARE RESULTS
    // ========================================

    const scenarioResults = new Map();

    for (const scenario of SCENARIOS) {
      scenarioResults.set(scenario.name, []);
    }

    // ========================================
    // EVALUATE EACH QUERY
    // ========================================

    for (let i = 0; i < evaluationDataset.length; i++) {
      const item = evaluationDataset[i];
      const queryEmbedding = queryEmbeddings[i];

      console.log("\n----------------------------------------");
      console.log(`QUERY ${item.id}/${evaluationDataset.length}`);
      console.log("----------------------------------------");
      console.log(`Intent: ${item.intent}`);
      console.log(`Question: ${item.query}`);

      const rankedChunks = retrieveCandidates(
        allChunks,
        item.query,
        queryEmbedding,
        item.intent,
      );

      console.log(`Retrieved primary candidates: ${rankedChunks.length}`);

      for (const scenario of SCENARIOS) {
        const result = evaluateScenario(
          rankedChunks,
          allChunks,
          item,
          scenario,
        );

        scenarioResults.get(scenario.name).push(result);

        console.log(`\n${scenario.name}`);
        console.log(
          `Primary: ${result.primaryChunks.length} | ` +
            `Adjacent: ${result.adjacentChunks.length} | ` +
            `Selected: ${result.selectedChunks.length}`,
        );

        console.log(
          `Primary P/R: ` +
            `${formatPercent(result.primaryMetrics.precision)} / ` +
            `${formatPercent(result.primaryMetrics.recall)}`,
        );

        console.log(
          `Context P/R: ` +
            `${formatPercent(result.contextMetrics.precision)} / ` +
            `${formatPercent(result.contextMetrics.recall)}`,
        );

        console.log(`Estimated tokens: ${result.totalTokens}`);

        console.log(
          `Selected IDs: [${result.selectedChunks
            .map((chunk) => chunk.id)
            .join(", ")}]`,
        );
      }
    }

    // ========================================
    // AGGREGATE SUMMARY
    // ========================================

    console.log("\n\n========================================");
    console.log("FINAL AGGREGATE RESULTS");
    console.log("========================================");

    const summaries = [];

    for (const scenario of SCENARIOS) {
      const results = scenarioResults.get(scenario.name);
      const summary = summarizeScenario(results);

      summaries.push({
        Scenario: scenario.name,
        "Primary P@K": formatPercent(summary.primaryPrecision),
        "Primary Recall": formatPercent(summary.primaryRecall),
        "Context Precision": formatPercent(summary.contextPrecision),
        "Context Recall": formatPercent(summary.contextRecall),
        "Context F1": formatPercent(summary.contextF1),
        "Avg Primary": summary.averagePrimaryChunks.toFixed(2),
        "Avg Adjacent": summary.averageAdjacentChunks.toFixed(2),
        "Avg Selected": summary.averageSelectedChunks.toFixed(2),
        "Avg Tokens": summary.averageTokens.toFixed(0),
      });
    }

    console.table(summaries);

    // ========================================
    // PER-QUERY COMPARISON
    // ========================================

    console.log("\n========================================");
    console.log("PER-QUERY CONTEXT RECALL");
    console.log("========================================");

    const perQueryRows = evaluationDataset.map((item, index) => {
      const row = { Query: item.id, Intent: item.intent };

      for (const scenario of SCENARIOS) {
        const result = scenarioResults.get(scenario.name)[index];

        row[scenario.name] = formatPercent(result.contextMetrics.recall);
      }

      return row;
    });

    console.table(perQueryRows);

    // ========================================
    // TOKEN COMPARISON
    // ========================================

    console.log("\n========================================");
    console.log("TOKEN USAGE COMPARISON");
    console.log("========================================");

    const baseline = scenarioResults.get(SCENARIOS[0].name);
    const baselineTokens = average(baseline.map((item) => item.totalTokens));

    for (const scenario of SCENARIOS) {
      const results = scenarioResults.get(scenario.name);
      const avgTokens = average(results.map((item) => item.totalTokens));

      const difference =
        baselineTokens > 0
          ? ((avgTokens - baselineTokens) / baselineTokens) * 100
          : 0;

      console.log(
        `${scenario.name}: ${avgTokens.toFixed(0)} tokens/query ` +
          `(${difference >= 0 ? "+" : ""}${difference.toFixed(2)}% vs baseline)`,
      );
    }

    console.log("\n========================================");
    console.log("EVALUATION COMPLETED");
    console.log("========================================");
  } finally {
    await prisma.$disconnect();
  }
};

runEvaluation().catch((error) => {
  console.error("\nEVALUATION FAILED:");
  console.error(error);
  process.exitCode = 1;
});
