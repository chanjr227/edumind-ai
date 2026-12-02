require("dotenv").config();

const prisma = require("../config/prisma");

const dataset = require("../services/rag/thresholdRobustnessDataset");

const {
  runThresholdEvaluation,
} = require("../services/rag/thresholdEvaluator");

const formatPercent = (value) => `${(value * 100).toFixed(2)}%`;

const printLine = () => console.log("=".repeat(100));

const main = async () => {
  try {
    const userId = Number(process.env.EVALUATION_USER_ID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("A valid EVALUATION_USER_ID is required.");
    }

    printLine();
    console.log("EDUMIND AI - THRESHOLD ROBUSTNESS EVALUATION");
    printLine();

    console.log(`User ID: ${userId}`);
    console.log(`Dataset: ${dataset.length} queries`);
    console.log(
      `In-scope: ${dataset.filter((item) => item.expectedInScope).length}`,
    );
    console.log(
      `Out-of-scope: ${dataset.filter((item) => !item.expectedInScope).length}`,
    );
    console.log(
      `Hard negatives: ${dataset.filter((item) => item.id >= 26).length}`,
    );

    console.log("\nRunning robustness evaluation...\n");

    const report = await runThresholdEvaluation({
      userId,
      dataset,
    });

    // ========================================
    // CONFIGURATION
    // ========================================

    printLine();
    console.log("EVALUATION CONFIGURATION");
    printLine();

    console.log(`Total chunks: ${report.configuration.totalChunks}`);
    console.log(`Total queries: ${report.configuration.totalQueries}`);
    console.log(`Thresholds: ${report.configuration.thresholds.join(", ")}`);

    // ========================================
    // COMPARISON
    // ========================================

    printLine();
    console.log("ROBUSTNESS THRESHOLD COMPARISON");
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

    // ========================================
    // CONFUSION MATRIX
    // ========================================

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

    // ========================================
    // HARD NEGATIVE ANALYSIS
    // ========================================

    printLine();
    console.log("HARD NEGATIVE SIMILARITY ANALYSIS");
    printLine();

    for (const item of report.details.filter(
      (result) => result.queryId >= 26,
    )) {
      console.log(
        `Q${item.queryId} | Similarity: ${item.topSimilarityScore.toFixed(6)}`,
      );

      console.log(`Query: ${item.query}`);
      console.log(
        `Top Chunk ID: ${item.topChunk.chunkId} | Chunk Index: ${item.topChunk.chunkIndex}`,
      );
      console.log("");
    }

    // ========================================
    // QUERY DETAILS
    // ========================================

    printLine();
    console.log("ALL QUERY SIMILARITY DETAILS");
    printLine();

    for (const item of report.details) {
      const label = item.expectedInScope
        ? "IN-SCOPE"
        : item.queryId >= 26
          ? "HARD NEGATIVE"
          : "OUT-OF-SCOPE";

      console.log(
        `Q${item.queryId} | ${label} | ${item.topSimilarityScore.toFixed(6)}`,
      );

      console.log(`Query: ${item.query}`);
    }

    // ========================================
    // BEST THRESHOLD
    // ========================================

    const ranked = [...report.experiments].sort((a, b) => {
      const f1Difference = b.metrics.f1Score - a.metrics.f1Score;

      if (f1Difference !== 0) {
        return f1Difference;
      }

      return b.metrics.balancedAccuracy - a.metrics.balancedAccuracy;
    });

    const best = ranked[0];

    printLine();
    console.log("BEST ROBUSTNESS EXPERIMENT");
    printLine();

    console.log(`Threshold: ${best.threshold.toFixed(2)}`);
    console.log(`F1-Score: ${formatPercent(best.metrics.f1Score)}`);
    console.log(
      `Balanced Accuracy: ${formatPercent(best.metrics.balancedAccuracy)}`,
    );
    console.log(`Precision: ${formatPercent(best.metrics.precision)}`);
    console.log(`Recall: ${formatPercent(best.metrics.recall)}`);
    console.log(`Specificity: ${formatPercent(best.metrics.specificity)}`);

    printLine();
    console.log("ROBUSTNESS EVALUATION COMPLETED");
    printLine();
  } catch (error) {
    console.error("\nROBUSTNESS EVALUATION FAILED");
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
