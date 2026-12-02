require("dotenv").config();

const fs = require("fs");
const path = require("path");

const evaluationDataset = require("../services/rag/evaluationDataset");

const {
  runRetrievalEvaluation,
} = require("../services/rag/retrievalEvaluator");

// ========================================
// CONFIGURATION
// ========================================

const TOP_K = 5;

const REPORT_DIRECTORY = path.join(__dirname, "../../evaluation-reports");

const METHOD_LABELS = {
  semantic: "SEMANTIC",
  semanticKeyword: "SEMANTIC + KEYWORD",
  semanticIntent: "SEMANTIC + KEYWORD + INTENT",
  bm25: "BM25",
  hybrid: "HYBRID 50:50",
};

// ========================================
// FORMAT METRICS
// ========================================

const formatMetrics = (metrics) => ({
  "Precision@5": metrics.precisionAtK.toFixed(4),
  "Recall@5": metrics.recallAtK.toFixed(4),
  "MRR@5": metrics.mrr.toFixed(4),
  "MAP@5": metrics.averagePrecisionAtK.toFixed(4),
});

// ========================================
// METRIC COMPARISON
// ========================================

const printMethodComparison = (comparison) => {
  console.log("\n========================================");
  console.log("RETRIEVAL METHOD COMPARISON");
  console.log("========================================");

  console.table(
    Object.entries(comparison).map(([method, metrics]) => ({
      Method: METHOD_LABELS[method] || method.toUpperCase(),
      ...formatMetrics(metrics),
    })),
  );
};

// ========================================
// WEIGHTED RRF EXPERIMENTS
// ========================================

const rankWeightedExperiments = (experiments) => {
  return [...experiments].sort((a, b) => {
    const metricsA = a.metrics;
    const metricsB = b.metrics;

    return (
      metricsB.averagePrecisionAtK - metricsA.averagePrecisionAtK ||
      metricsB.mrr - metricsA.mrr ||
      metricsB.recallAtK - metricsA.recallAtK ||
      metricsB.precisionAtK - metricsA.precisionAtK
    );
  });
};

const printWeightedExperiments = (experiments) => {
  console.log("\n========================================");
  console.log("WEIGHTED RRF EXPERIMENTS");
  console.log("========================================");

  const rankedExperiments = rankWeightedExperiments(experiments);

  console.table(
    rankedExperiments.map((experiment, index) => ({
      Rank: index + 1,
      Configuration: experiment.name,
      "Semantic Weight": experiment.weights.semantic.toFixed(2),
      "BM25 Weight": experiment.weights.bm25.toFixed(2),
      ...formatMetrics(experiment.metrics),
    })),
  );

  return rankedExperiments;
};

// ========================================
// BEST WEIGHTED CONFIGURATION
// ========================================

const printBestWeightedConfiguration = (best) => {
  console.log("\n========================================");
  console.log("BEST WEIGHTED RRF CONFIGURATION");
  console.log("========================================");

  if (!best) {
    console.log("No best configuration found.");
    return;
  }

  console.log("Configuration:", best.name);
  console.log("Semantic Weight:", best.weights.semantic);
  console.log("BM25 Weight:", best.weights.bm25);

  console.table([formatMetrics(best.metrics)]);
};

// ========================================
// ERROR ANALYSIS
// ========================================

const analyzeRetrievalErrors = (results) => {
  let totalFalsePositives = 0;
  let totalFalseNegatives = 0;
  let totalRelevantRetrieved = 0;

  const queryReports = results.map((item) => {
    const retrievedIds = item.retrievedIds.slice(0, TOP_K);
    const relevantIds = item.relevantIds;

    const relevantSet = new Set(relevantIds);
    const retrievedSet = new Set(retrievedIds);

    const falsePositives = retrievedIds.filter((id) => !relevantSet.has(id));

    const falseNegatives = relevantIds.filter((id) => !retrievedSet.has(id));

    const truePositives = retrievedIds.filter((id) => relevantSet.has(id));

    totalFalsePositives += falsePositives.length;
    totalFalseNegatives += falseNegatives.length;
    totalRelevantRetrieved += truePositives.length;

    return {
      queryId: item.queryId,
      query: item.query,
      retrievedIds,
      relevantIds,
      truePositives,
      falsePositives,
      falseNegatives,
      reciprocalRank: item.reciprocalRank,
      averagePrecisionAtK: item.averagePrecisionAtK,
    };
  });

  return {
    summary: {
      totalQueries: results.length,
      totalFalsePositives,
      totalFalseNegatives,
      totalRelevantRetrieved,
    },
    queryReports,
  };
};

// ========================================
// PRINT ERROR ANALYSIS
// ========================================

const printErrorAnalysis = (method, results) => {
  const analysis = analyzeRetrievalErrors(results);

  console.log("\n========================================");
  console.log(`ERROR ANALYSIS: ${method}`);
  console.log("========================================");

  console.log("Summary:");

  console.table([analysis.summary]);

  for (const item of analysis.queryReports) {
    if (item.falsePositives.length === 0 && item.falseNegatives.length === 0) {
      continue;
    }

    console.log(`\nQuery ${item.queryId}: ${item.query}`);

    console.log("Retrieved:", item.retrievedIds);
    console.log("Relevant:", item.relevantIds);

    console.log("Correctly Retrieved:", item.truePositives);
    console.log("False Positives:", item.falsePositives);
    console.log("False Negatives:", item.falseNegatives);

    console.log("Reciprocal Rank:", item.reciprocalRank.toFixed(4));

    console.log("Average Precision:", item.averagePrecisionAtK.toFixed(4));
  }

  return analysis;
};

// ========================================
// BEST METHOD BY MAP@5
// ========================================

const findBestMethod = (comparison) => {
  return (
    Object.entries(comparison)
      .map(([method, metrics]) => ({
        method,
        metrics,
      }))
      .sort(
        (a, b) =>
          b.metrics.averagePrecisionAtK - a.metrics.averagePrecisionAtK ||
          b.metrics.mrr - a.metrics.mrr ||
          b.metrics.recallAtK - a.metrics.recallAtK,
      )[0] || null
  );
};

const printBestMethod = (comparison) => {
  console.log("\n========================================");
  console.log("BEST RETRIEVAL METHOD");
  console.log("========================================");

  const best = findBestMethod(comparison);

  if (!best) {
    console.log("No retrieval method available.");
    return null;
  }

  console.log("Method:", METHOD_LABELS[best.method] || best.method);

  console.log("Selection Metric: MAP@5");

  console.table([formatMetrics(best.metrics)]);

  return best;
};

// ========================================
// SAVE JSON REPORT
// ========================================

const saveEvaluationReport = ({
  userId,
  report,
  rankedExperiments,
  errorAnalyses,
  bestMethod,
}) => {
  fs.mkdirSync(REPORT_DIRECTORY, {
    recursive: true,
  });

  const generatedAt = new Date().toISOString();

  const timestamp = generatedAt.replace(/[:.]/g, "-");

  const fileName = `retrieval-evaluation-${timestamp}.json`;

  const filePath = path.join(REPORT_DIRECTORY, fileName);

  const evaluationReport = {
    metadata: {
      project: "EduMind AI",
      evaluationType: "RETRIEVAL_EVALUATION",
      generatedAt,
      userId,
      totalQuestions: evaluationDataset.length,
      topK: TOP_K,
      selectionMetric: "MAP@5",
    },

    configuration: report.configuration,

    dataset: evaluationDataset.map((item) => ({
      id: item.id,
      query: item.query,
      intent: item.intent,
      relevantChunkIds: item.relevantChunkIds,
    })),

    comparison: report.comparison,

    weightedExperiments: rankedExperiments,

    bestWeightedHybrid: report.bestWeightedHybrid,

    details: report.details,

    errorAnalysis: errorAnalyses,

    bestMethod: bestMethod
      ? {
          method: bestMethod.method,
          label: METHOD_LABELS[bestMethod.method] || bestMethod.method,
          selectionMetric: "MAP@5",
          metrics: bestMethod.metrics,
        }
      : null,
  };

  fs.writeFileSync(filePath, JSON.stringify(evaluationReport, null, 2), "utf8");

  console.log("\n========================================");
  console.log("RETRIEVAL REPORT SAVED");
  console.log("========================================");

  console.log("File:", fileName);
  console.log("Location:", filePath);

  return {
    fileName,
    filePath,
    generatedAt,
  };
};

// ========================================
// MAIN
// ========================================

const main = async () => {
  try {
    const userId = Number(process.env.EVALUATION_USER_ID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Set EVALUATION_USER_ID in your environment first.");
    }

    console.log("========================================");
    console.log("EDUMIND AI - RETRIEVAL EVALUATION");
    console.log("========================================");

    console.log("User ID:", userId);
    console.log("Dataset:", evaluationDataset.length, "queries");

    console.log("\nRunning retrieval evaluation...");
    console.log("Generating query embeddings and retrieving chunks.\n");

    const report = await runRetrievalEvaluation({
      userId,
      dataset: evaluationDataset,
    });

    // ========================================
    // CONFIGURATION
    // ========================================

    console.log("\n========================================");
    console.log("EVALUATION CONFIGURATION");
    console.log("========================================");

    console.log(report.configuration);

    // ========================================
    // METHOD COMPARISON
    // ========================================

    printMethodComparison(report.comparison);

    // ========================================
    // WEIGHTED RRF EXPERIMENTS
    // ========================================

    const rankedExperiments = printWeightedExperiments(
      report.weightedExperiments,
    );

    // ========================================
    // BEST WEIGHTED CONFIGURATION
    // ========================================

    printBestWeightedConfiguration(report.bestWeightedHybrid);

    // ========================================
    // BEST WEIGHTED QUERY DETAILS
    // ========================================

    const best = report.bestWeightedHybrid;

    const bestDetails = report.weightedExperiments.find(
      (experiment) => experiment.name === best?.name,
    );

    if (bestDetails) {
      console.log("\n========================================");
      console.log("BEST WEIGHTED CONFIGURATION DETAILS");
      console.log("========================================");

      for (const item of bestDetails.results) {
        console.log(`\nQuery ${item.queryId}: ${item.query}`);

        console.log("Retrieved:", item.retrievedIds);
        console.log("Relevant:", item.relevantIds);

        console.log("Precision@5:", item.precisionAtK.toFixed(4));

        console.log("Recall@5:", item.recallAtK.toFixed(4));

        console.log("Reciprocal Rank@5:", item.reciprocalRank.toFixed(4));

        console.log(
          "Average Precision@5:",
          item.averagePrecisionAtK.toFixed(4),
        );
      }
    }

    // ========================================
    // ERROR ANALYSIS FOR ALL METHODS
    // ========================================

    const errorAnalyses = {};

    for (const [method, results] of Object.entries(report.details)) {
      const label = METHOD_LABELS[method] || method.toUpperCase();

      errorAnalyses[method] = printErrorAnalysis(label, results);
    }

    // ========================================
    // BEST RETRIEVAL METHOD
    // ========================================

    const bestMethod = printBestMethod(report.comparison);

    // ========================================
    // SAVE REPORT
    // ========================================

    saveEvaluationReport({
      userId,
      report,
      rankedExperiments,
      errorAnalyses,
      bestMethod,
    });

    // ========================================
    // COMPLETED
    // ========================================

    console.log("\n========================================");
    console.log("EVALUATION COMPLETED");
    console.log("========================================");
  } catch (error) {
    console.error("\nEvaluation failed:", error);
    process.exitCode = 1;
  }
};

main();
