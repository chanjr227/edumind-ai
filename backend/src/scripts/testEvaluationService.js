const {
  evaluateRetrieval,
  calculateAverageMetrics,
} = require("../services/rag/evaluationService");

const evaluationDataset = require("../services/rag/evaluationDataset");

// Simulasi hasil retrieval.
// Nanti akan diganti dengan hasil asli Semantic, BM25, dan Hybrid.
const simulatedResults = {
  1: [1, 2, 3, 4, 5],
  2: [2, 3, 4, 5, 6],
  3: [3, 2, 1, 4, 5],
};

const testResults = [];

console.log("========================================");
console.log("RETRIEVAL EVALUATION TEST");
console.log("========================================");

for (const item of evaluationDataset.slice(0, 3)) {
  const retrievedIds = simulatedResults[item.id];

  const metrics = evaluateRetrieval({
    retrievedIds,
    relevantIds: item.relevantChunkIds,
    k: 5,
  });

  testResults.push(metrics);

  console.log(`\nQuery ${item.id}: ${item.query}`);
  console.log("Retrieved IDs:", retrievedIds);
  console.log("Relevant IDs:", item.relevantChunkIds);

  console.log("Precision@5:", metrics.precisionAtK.toFixed(4));
  console.log("Recall@5:", metrics.recallAtK.toFixed(4));
  console.log("Reciprocal Rank:", metrics.reciprocalRank.toFixed(4));
  console.log("Average Precision@5:", metrics.averagePrecisionAtK.toFixed(4));
}

const averageMetrics = calculateAverageMetrics(testResults);

console.log("\n========================================");
console.log("AVERAGE METRICS");
console.log("========================================");

console.log("Precision@5:", averageMetrics.precisionAtK.toFixed(4));

console.log("Recall@5:", averageMetrics.recallAtK.toFixed(4));

console.log("MRR:", averageMetrics.mrr.toFixed(4));

console.log("MAP@5:", averageMetrics.averagePrecisionAtK.toFixed(4));

console.log("\nEvaluation test completed.");
