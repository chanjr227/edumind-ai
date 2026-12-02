require("dotenv").config();

const prisma = require("../config/prisma");

const dataset = require("../services/rag/thresholdEvaluationDataset");

const {
  runThresholdEvaluation,
} = require("../services/rag/thresholdEvaluator");

// ========================================
// FORMAT
// ========================================

const formatPercent = (value) => {
  return `${(value * 100).toFixed(2)}%`;
};

const printLine = () => {
  console.log("=".repeat(100));
};

// ========================================
// MAIN
// ========================================

const main = async () => {
  try {
    const userId = Number(process.env.EVALUATION_USER_ID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Set a valid EVALUATION_USER_ID environment variable.");
    }

    printLine();
    console.log("EDUMIND AI - THRESHOLD EVALUATION");
    printLine();

    console.log(`User ID: ${userId}`);
    console.log(`Dataset: ${dataset.length} queries`);
    console.log("");

    console.log("Running threshold evaluation...");
    console.log("Generating query embeddings and calculating similarities.");
    console.log("");

    const report = await runThresholdEvaluation({
      userId,
      dataset,
    });

    // ------------------------------------
    // CONFIGURATION
    // ------------------------------------

    printLine();
    console.log("EVALUATION CONFIGURATION");
    printLine();

    console.log(`Total chunks       : ${report.configuration.totalChunks}`);

    console.log(`Total queries      : ${report.configuration.totalQueries}`);

    console.log(`In-scope queries   : ${report.configuration.inScopeQueries}`);

    console.log(
      `Out-of-scope       : ${report.configuration.outOfScopeQueries}`,
    );

    console.log(
      `Thresholds         : ${report.configuration.thresholds.join(", ")}`,
    );

    console.log(`Retrieval method   : ${report.configuration.retrievalMethod}`);

    console.log("");

    // ------------------------------------
    // COMPARISON TABLE
    // ------------------------------------

    printLine();
    console.log("THRESHOLD COMPARISON");
    printLine();

    console.log(
      [
        "Threshold".padEnd(12),
        "Precision".padEnd(12),
        "Recall".padEnd(12),
        "Specificity".padEnd(14),
        "F1-Score".padEnd(12),
        "Accuracy".padEnd(12),
        "Balanced Acc.",
      ].join(" | "),
    );

    console.log("-".repeat(100));

    for (const experiment of report.experiments) {
      const { threshold, metrics } = experiment;

      console.log(
        [
          threshold.toFixed(2).padEnd(12),
          formatPercent(metrics.precision).padEnd(12),
          formatPercent(metrics.recall).padEnd(12),
          formatPercent(metrics.specificity).padEnd(14),
          formatPercent(metrics.f1Score).padEnd(12),
          formatPercent(metrics.accuracy).padEnd(12),
          formatPercent(metrics.balancedAccuracy),
        ].join(" | "),
      );
    }

    console.log("");

    // ------------------------------------
    // CONFUSION MATRIX
    // ------------------------------------

    printLine();
    console.log("CONFUSION MATRIX");
    printLine();

    for (const experiment of report.experiments) {
      const matrix = experiment.confusionMatrix;

      console.log(`\nThreshold: ${experiment.threshold.toFixed(2)}`);

      console.log(`True Positive : ${matrix.truePositive}`);
      console.log(`True Negative : ${matrix.trueNegative}`);
      console.log(`False Positive: ${matrix.falsePositive}`);
      console.log(`False Negative: ${matrix.falseNegative}`);
    }

    console.log("");

    // ------------------------------------
    // QUERY SIMILARITY DETAILS
    // ------------------------------------

    printLine();
    console.log("QUERY SIMILARITY DETAILS");
    printLine();

    for (const item of report.details) {
      const scopeLabel = item.expectedInScope ? "IN-SCOPE" : "OUT-OF-SCOPE";

      console.log(
        `\nQ${item.queryId} | ${scopeLabel} | Similarity: ${item.topSimilarityScore.toFixed(6)}`,
      );

      console.log(`Query: ${item.query}`);

      console.log(
        `Top Chunk ID: ${item.topChunk.chunkId} | Chunk Index: ${item.topChunk.chunkIndex}`,
      );
    }

    console.log("");

    // ------------------------------------
    // BEST THRESHOLD
    // ------------------------------------

    const rankedExperiments = [...report.experiments].sort((a, b) => {
      const f1Difference = b.metrics.f1Score - a.metrics.f1Score;

      if (f1Difference !== 0) {
        return f1Difference;
      }

      return b.metrics.balancedAccuracy - a.metrics.balancedAccuracy;
    });

    const best = rankedExperiments[0];

    printLine();
    console.log("BEST EXPERIMENT");
    printLine();

    console.log(`Threshold        : ${best.threshold.toFixed(2)}`);

    console.log(`F1-Score         : ${formatPercent(best.metrics.f1Score)}`);

    console.log(
      `Balanced Accuracy: ${formatPercent(best.metrics.balancedAccuracy)}`,
    );

    console.log(`Precision        : ${formatPercent(best.metrics.precision)}`);

    console.log(`Recall           : ${formatPercent(best.metrics.recall)}`);

    console.log("");

    console.log(
      "Note: Best threshold is selected by F1-Score, then Balanced Accuracy.",
    );

    console.log(
      "This result is preliminary and depends on the evaluation dataset.",
    );

    printLine();
    console.log("THRESHOLD EVALUATION COMPLETED");
    printLine();
  } catch (error) {
    console.error("\nTHRESHOLD EVALUATION FAILED");
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
