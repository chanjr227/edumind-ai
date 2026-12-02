require("dotenv").config();

const fs = require("fs");
const path = require("path");
const prisma = require("../config/prisma");

// ========================================
// CONFIGURATION
// ========================================

const REPORT_DIR = path.join(__dirname, "../../evaluation-reports");

const RETRIEVAL_PREFIX = "retrieval-evaluation-";
const ANSWER_PREFIX = "answer-evaluation-";

// ========================================
// FILE HELPERS
// ========================================

const findLatestReport = (prefix) => {
  if (!fs.existsSync(REPORT_DIR)) {
    throw new Error("Evaluation report directory does not exist.");
  }

  const files = fs
    .readdirSync(REPORT_DIR)
    .filter((file) => file.startsWith(prefix) && file.endsWith(".json"))
    .map((file) => ({
      name: file,
      fullPath: path.join(REPORT_DIR, file),
      modifiedAt: fs.statSync(path.join(REPORT_DIR, file)).mtimeMs,
    }))
    .sort((a, b) => b.modifiedAt - a.modifiedAt);

  if (files.length === 0) {
    throw new Error(`No report found for prefix: ${prefix}`);
  }

  return files[0];
};

const readJson = (filePath) => {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(
      `Failed to read JSON report: ${path.basename(filePath)}. ${error.message}`,
    );
  }
};

const average = (values) => {
  const validValues = values.filter(
    (value) => typeof value === "number" && Number.isFinite(value),
  );

  if (validValues.length === 0) {
    return null;
  }

  return (
    validValues.reduce((total, value) => total + value, 0) / validValues.length
  );
};

// ========================================
// VALIDATION
// ========================================

const validateReports = (retrieval, answer) => {
  if (!Array.isArray(retrieval.dataset)) {
    throw new Error("Retrieval report dataset is missing or invalid.");
  }

  if (!retrieval.details?.semantic) {
    throw new Error("Semantic retrieval details are missing.");
  }

  if (!Array.isArray(answer.results)) {
    throw new Error("Answer evaluation results are missing or invalid.");
  }

  if (!answer.metrics) {
    throw new Error("Answer evaluation metrics are missing.");
  }

  const retrievalUserId = Number(retrieval.metadata?.userId);
  const answerUserId = Number(answer.configuration?.evaluationUserId);

  if (
    !Number.isSafeInteger(retrievalUserId) ||
    !Number.isSafeInteger(answerUserId) ||
    retrievalUserId !== answerUserId
  ) {
    throw new Error(
      `User ID mismatch. Retrieval: ${retrievalUserId}, Answer: ${answerUserId}`,
    );
  }

  const retrievalIds = retrieval.dataset.map((item) => item.id);
  const answerIds = answer.results.map((item) => item.id);

  if (new Set(retrievalIds).size !== retrievalIds.length) {
    throw new Error("Duplicate question IDs found in retrieval dataset.");
  }

  if (new Set(answerIds).size !== answerIds.length) {
    throw new Error("Duplicate question IDs found in answer results.");
  }

  const retrievalIdSet = new Set(retrievalIds);
  const answerIdSet = new Set(answerIds);

  const missingAnswers = retrievalIds.filter((id) => !answerIdSet.has(id));
  const missingRetrievals = answerIds.filter((id) => !retrievalIdSet.has(id));

  if (missingAnswers.length > 0 || missingRetrievals.length > 0) {
    throw new Error(
      `Question ID mismatch. Missing answers: ${
        missingAnswers.join(", ") || "none"
      }. Missing retrievals: ${missingRetrievals.join(", ") || "none"}.`,
    );
  }

  return {
    userId: retrievalUserId,
    totalQuestions: retrievalIds.length,
    matchedQuestions: retrievalIds.length,
  };
};

// ========================================
// INDEX RESULTS
// ========================================

const indexByQuestionId = (items, idField) => {
  return new Map(items.map((item) => [item[idField], item]));
};

// ========================================
// LOAD SOURCE CHUNKS FROM DATABASE
// ========================================

const loadSourceChunks = async (answerResults) => {
  console.log("\n========================================");
  console.log("LOADING SOURCE CHUNKS");
  console.log("========================================");

  const chunkIds = [
    ...new Set(
      answerResults.flatMap((result) =>
        Array.isArray(result.sources)
          ? result.sources
              .map((source) => Number(source.chunkId))
              .filter((id) => Number.isSafeInteger(id) && id > 0)
          : [],
      ),
    ),
  ];

  console.log("Unique chunk IDs:", chunkIds.length);

  if (chunkIds.length === 0) {
    console.log("No source chunk IDs found.");
    return new Map();
  }

  const chunks = await prisma.ragChunk.findMany({
    where: {
      id: {
        in: chunkIds,
      },
    },
    select: {
      id: true,
      documentId: true,
      chunkIndex: true,
      content: true,
      document: {
        select: {
          originalName: true,
        },
      },
    },
  });

  const chunkMap = new Map(chunks.map((chunk) => [chunk.id, chunk]));

  const missingIds = chunkIds.filter((id) => !chunkMap.has(id));

  console.log("Chunks found:", chunks.length);
  console.log("Chunks missing:", missingIds.length);

  if (missingIds.length > 0) {
    console.warn("Missing chunk IDs:", missingIds.join(", "));
  }

  return chunkMap;
};

// ========================================
// ENRICH ANSWER SOURCES
// ========================================

const enrichSources = (sources, chunkMap) => {
  if (!Array.isArray(sources)) {
    return [];
  }

  return sources.map((source) => {
    const chunkId = Number(source.chunkId);
    const chunk = chunkMap.get(chunkId);

    if (!chunk) {
      return {
        ...source,
        content: null,
      };
    }

    return {
      ...source,

      // Actual content from RagChunk
      content: chunk.content,

      // Preserve original metadata, with database fallback
      documentId: source.documentId ?? chunk.documentId,
      chunkIndex: source.chunkIndex ?? chunk.chunkIndex,
      documentName: source.documentName || chunk.document?.originalName || null,
    };
  });
};

// ========================================
// PER-QUESTION REPORT
// ========================================

const buildQuestionReports = (retrieval, answer, chunkMap) => {
  const retrievalDataset = indexByQuestionId(retrieval.dataset, "id");

  const semanticResults = indexByQuestionId(
    retrieval.details.semantic,
    "queryId",
  );

  const methodResults = {};

  for (const [method, results] of Object.entries(retrieval.details)) {
    methodResults[method] = indexByQuestionId(results, "queryId");
  }

  const answerResults = indexByQuestionId(answer.results, "id");

  return [...retrievalDataset.values()]
    .sort((a, b) => a.id - b.id)
    .map((question) => {
      const retrievalResult = semanticResults.get(question.id);
      const answerResult = answerResults.get(question.id);

      if (!retrievalResult || !answerResult) {
        throw new Error(
          `Incomplete evaluation data for question ID ${question.id}.`,
        );
      }

      const evaluation = answerResult.evaluation || {};
      const scores = evaluation.scores || {};

      const perMethod = {};

      for (const [method, resultMap] of Object.entries(methodResults)) {
        const result = resultMap.get(question.id);

        perMethod[method] = result
          ? {
              retrievedIds: result.retrievedIds,
              relevantIds: result.relevantIds,
              precisionAtK: result.precisionAtK,
              recallAtK: result.recallAtK,
              reciprocalRank: result.reciprocalRank,
              averagePrecisionAtK: result.averagePrecisionAtK,
            }
          : null;
      }

      return {
        id: question.id,
        question: question.query,
        intent: question.intent,

        retrieval: {
          method: "SEMANTIC",
          retrievedIds: retrievalResult.retrievedIds,
          relevantIds: retrievalResult.relevantIds,
          precisionAtK: retrievalResult.precisionAtK,
          recallAtK: retrievalResult.recallAtK,
          reciprocalRank: retrievalResult.reciprocalRank,
          averagePrecisionAtK: retrievalResult.averagePrecisionAtK,
        },

        retrievalMethodComparison: perMethod,

        answer: {
          status: answerResult.status,
          text: answerResult.answer || null,

          // Enriched source data
          sources: enrichSources(answerResult.sources, chunkMap),

          retrievalMetadata: answerResult.retrieval || null,
        },

        answerEvaluation: {
          model: evaluation.model || null,
          scores,
          overallScore: evaluation.overallScore ?? null,
          overallPercentage: evaluation.overallPercentage ?? null,
          details: evaluation.details || null,
          citationAudit: evaluation.citationAudit || null,
          overallAssessment: evaluation.overallAssessment || null,
        },
      };
    });
};

// ========================================
// PER-INTENT SUMMARY
// ========================================

const buildIntentSummary = (questions) => {
  const groups = {};

  for (const question of questions) {
    const intent = question.intent || "UNKNOWN";

    if (!groups[intent]) {
      groups[intent] = [];
    }

    groups[intent].push(question);
  }

  return Object.fromEntries(
    Object.entries(groups).map(([intent, items]) => {
      const retrieval = {
        precisionAtK: average(items.map((item) => item.retrieval.precisionAtK)),
        recallAtK: average(items.map((item) => item.retrieval.recallAtK)),
        mrr: average(items.map((item) => item.retrieval.reciprocalRank)),
        mapAtK: average(
          items.map((item) => item.retrieval.averagePrecisionAtK),
        ),
      };

      const answer = {};

      for (const key of [
        "faithfulness",
        "answerRelevance",
        "completeness",
        "citationAccuracy",
      ]) {
        answer[key] = average(
          items.map((item) => item.answerEvaluation.scores?.[key]),
        );
      }

      answer.overallScore = average(
        items.map((item) => item.answerEvaluation.overallScore),
      );

      return [
        intent,
        {
          questionCount: items.length,
          retrieval,
          answer,
        },
      ];
    }),
  );
};

// ========================================
// SUMMARY
// ========================================

const buildSummary = (retrieval, answer, questions) => {
  const completed = questions.filter(
    (item) => item.answer.status === "COMPLETED",
  ).length;

  const failed = questions.length - completed;

  const citationAudits = questions
    .map((item) => item.answerEvaluation.citationAudit)
    .filter(Boolean);

  const invalidCitationQuestions = citationAudits.filter(
    (audit) => audit.hasInvalidCitations,
  ).length;

  return {
    totalQuestions: questions.length,
    completed,
    failed,

    retrieval: {
      bestMethod: retrieval.bestMethod?.label || "UNKNOWN",
      selectionMetric: retrieval.bestMethod?.selectionMetric || "MAP@5",
      semantic: retrieval.comparison.semantic,
      bestWeightedHybrid: retrieval.bestWeightedHybrid,
    },

    answer: {
      faithfulness: answer.metrics.faithfulness,
      answerRelevance: answer.metrics.answerRelevance,
      completeness: answer.metrics.completeness,
      citationAccuracy: answer.metrics.citationAccuracy,
      overallScore: answer.metrics.overallScore,
    },

    citationAudit: {
      auditedQuestions: citationAudits.length,
      invalidCitationQuestions,
    },
  };
};

// ========================================
// MAIN
// ========================================

const main = async () => {
  try {
    console.log("========================================");
    console.log("EDUMIND AI - UNIFIED RAG EVALUATION");
    console.log("========================================");

    // Locate reports

    const retrievalFile = findLatestReport(RETRIEVAL_PREFIX);
    const answerFile = findLatestReport(ANSWER_PREFIX);

    console.log("\nRetrieval report:", retrievalFile.name);
    console.log("Answer report:", answerFile.name);

    // Read reports

    const retrieval = readJson(retrievalFile.fullPath);
    const answer = readJson(answerFile.fullPath);

    // Validate

    const validation = validateReports(retrieval, answer);

    console.log("\n========================================");
    console.log("REPORT VALIDATION");
    console.log("========================================");

    console.log(validation);

    // Load actual source content from MySQL

    const chunkMap = await loadSourceChunks(answer.results);

    // Build unified report

    const questions = buildQuestionReports(retrieval, answer, chunkMap);

    const summary = buildSummary(retrieval, answer, questions);
    const intentSummary = buildIntentSummary(questions);

    const totalSources = questions.reduce(
      (total, question) => total + question.answer.sources.length,
      0,
    );

    const sourcesWithContent = questions.reduce(
      (total, question) =>
        total +
        question.answer.sources.filter(
          (source) => typeof source.content === "string",
        ).length,
      0,
    );

    const report = {
      metadata: {
        project: "EduMind AI",
        evaluationType: "UNIFIED_RAG_EVALUATION",
        generatedAt: new Date().toISOString(),
        userId: validation.userId,
        totalQuestions: validation.totalQuestions,
        matchedQuestions: validation.matchedQuestions,
      },

      sourceReports: {
        retrieval: retrievalFile.name,
        answer: answerFile.name,
      },

      configuration: {
        retrieval: retrieval.configuration,
        answer: answer.configuration,
      },

      summary,

      retrievalComparison: retrieval.comparison,

      weightedExperiments: retrieval.weightedExperiments,

      bestWeightedHybrid: retrieval.bestWeightedHybrid,

      bestMethod: retrieval.bestMethod,

      errorAnalysis: retrieval.errorAnalysis,

      perIntent: intentSummary,

      questions,
    };

    // Save report

    fs.mkdirSync(REPORT_DIR, { recursive: true });

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

    const outputFile = `unified-rag-evaluation-${timestamp}.json`;
    const outputPath = path.join(REPORT_DIR, outputFile);

    fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), "utf8");

    // Console summary

    console.log("\n========================================");
    console.log("UNIFIED EVALUATION SUMMARY");
    console.log("========================================");

    console.log(JSON.stringify(summary, null, 2));

    console.log("\n========================================");
    console.log("SOURCE CONTENT SUMMARY");
    console.log("========================================");

    console.log({
      totalSources,
      sourcesWithContent,
      sourcesWithoutContent: totalSources - sourcesWithContent,
    });

    console.log("\n========================================");
    console.log("PER-INTENT SUMMARY");
    console.log("========================================");

    console.log(JSON.stringify(intentSummary, null, 2));

    console.log("\n========================================");
    console.log("UNIFIED REPORT SAVED");
    console.log("========================================");

    console.log("File:", outputFile);
    console.log("Location:", outputPath);

    console.log("\n========================================");
    console.log("EVALUATION COMPLETED");
    console.log("========================================");
  } catch (error) {
    console.error("\nUnified evaluation failed:", error);

    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
