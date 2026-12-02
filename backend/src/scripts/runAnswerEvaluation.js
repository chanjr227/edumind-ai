require("dotenv").config();

const fs = require("fs");
const path = require("path");

const prisma = require("../config/prisma");

const { generateAIResponse } = require("../services/aiService");
const { generateEmbeddings } = require("../services/rag/embeddingService");
const { optimizeContext } = require("../services/rag/contextOptimizer");
const { rerankCandidates } = require("../services/rag/rerankingService");
const { evaluateAnswer } = require("../services/rag/answerEvaluator");

const evaluationDataset = require("./answerEvaluationDataset");

// ========================================
// CONFIGURATION
// ========================================

const EVALUATION_USER_ID = Number(process.env.EVALUATION_USER_ID);

const SEMANTIC_TOP_K = 20;
const FINAL_TOP_K = 5;

const CONTEXT_TOKEN_BUDGET = 3000;
const CONTEXT_EXPANSION_LIMIT = 1;
const MIN_SIMILARITY_THRESHOLD = 0.65;

// Maksimal sekitar 7 permintaan Gemini per menit.
const GEMINI_REQUEST_INTERVAL_MS = 8500;

// Retry tambahan jika Gemini masih mengembalikan HTTP 429.
const MAX_GEMINI_RETRIES = 3;

// Tambahan waktu setelah retryDelay dari Gemini.
const RETRY_EXTRA_DELAY_MS = 2000;

// Set EVALUATION_FORCE_FULL_RUN=true untuk mengabaikan
// hasil evaluasi sebelumnya dan menjalankan seluruh dataset.
const FORCE_FULL_RUN = process.env.EVALUATION_FORCE_FULL_RUN === "true";

const OUTPUT_SEPARATOR = "=".repeat(65);

const GEMINI_MODEL =
  process.env.GEMINI_EVALUATION_MODEL ||
  process.env.GEMINI_MODEL ||
  "gemini-3.5-flash-lite";

const reportsDirectory = path.join(__dirname, "../../evaluation-reports");

// Mengatur jarak antarpermintaan Gemini.
let lastGeminiRequestAt = 0;

// ========================================
// DELAY
// ========================================

const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForGeminiSlot() {
  const elapsed = Date.now() - lastGeminiRequestAt;

  const remaining = GEMINI_REQUEST_INTERVAL_MS - elapsed;

  if (remaining > 0) {
    console.log(
      `Gemini rate-limit protection: waiting ${Math.ceil(
        remaining / 1000,
      )} seconds...`,
    );

    await sleep(remaining);
  }
}

// ========================================
// GEMINI ERROR HANDLING
// ========================================

function isRateLimitError(error) {
  const message = String(error?.message || error || "");

  return (
    error?.status === 429 ||
    error?.code === 429 ||
    message.includes('"code":429') ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("Too Many Requests")
  );
}

function getRetryDelay(error) {
  const message = String(error?.message || error || "");

  // Format Gemini:
  // "retryDelay":"14s"
  const retryDelayMatch = message.match(
    /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i,
  );

  if (retryDelayMatch) {
    return Number(retryDelayMatch[1]) * 1000;
  }

  // Format alternatif:
  // "Please retry in 14.9s"
  const retryMessageMatch = message.match(/retry in\s+(\d+(?:\.\d+)?)s/i);

  if (retryMessageMatch) {
    return Number(retryMessageMatch[1]) * 1000;
  }

  return 15000;
}

// Semua pemanggilan generateContent melalui wrapper ini.
// Termasuk pembuatan jawaban dan evaluasi jawaban.
async function callGeminiWithRateLimit(operation, label) {
  for (let attempt = 1; attempt <= MAX_GEMINI_RETRIES + 1; attempt++) {
    await waitForGeminiSlot();

    lastGeminiRequestAt = Date.now();

    try {
      console.log(`Gemini request: ${label}`);

      return await operation();
    } catch (error) {
      if (!isRateLimitError(error)) {
        throw error;
      }

      if (attempt > MAX_GEMINI_RETRIES) {
        throw error;
      }

      const retryDelay = getRetryDelay(error);
      const totalDelay = retryDelay + RETRY_EXTRA_DELAY_MS;

      console.warn(`Gemini HTTP 429. Retry ${attempt}/${MAX_GEMINI_RETRIES}.`);

      console.warn(
        `Waiting ${Math.ceil(totalDelay / 1000)} seconds before retry...`,
      );

      await sleep(totalDelay);
    }
  }

  throw new Error(`Gemini request failed: ${label}`);
}

// ========================================
// REPORT MANAGEMENT
// ========================================

function getReportConfiguration(userId) {
  return {
    evaluationUserId: userId,
    model: GEMINI_MODEL,
    semanticTopK: SEMANTIC_TOP_K,
    finalTopK: FINAL_TOP_K,
    tokenBudget: CONTEXT_TOKEN_BUDGET,
    expansionLimit: CONTEXT_EXPANSION_LIMIT,
    similarityThreshold: MIN_SIMILARITY_THRESHOLD,
  };
}

function isSameConfiguration(previousConfiguration, currentConfiguration) {
  if (!previousConfiguration) {
    return false;
  }

  return Object.keys(currentConfiguration).every(
    (key) => previousConfiguration[key] === currentConfiguration[key],
  );
}

function findLatestCompatibleReport(configuration) {
  if (!fs.existsSync(reportsDirectory)) {
    return null;
  }

  const reportFiles = fs
    .readdirSync(reportsDirectory)
    .filter(
      (file) => file.startsWith("answer-evaluation-") && file.endsWith(".json"),
    )
    .map((file) => ({
      file,
      fullPath: path.join(reportsDirectory, file),
      modifiedAt: fs.statSync(path.join(reportsDirectory, file)).mtimeMs,
    }))
    .sort((a, b) => b.modifiedAt - a.modifiedAt);

  for (const reportFile of reportFiles) {
    try {
      const report = JSON.parse(fs.readFileSync(reportFile.fullPath, "utf8"));

      if (
        isSameConfiguration(report.configuration, configuration) &&
        Array.isArray(report.results)
      ) {
        return {
          ...report,
          reportPath: reportFile.fullPath,
        };
      }
    } catch (error) {
      console.warn(`Skipping unreadable report: ${reportFile.file}`);
    }
  }

  return null;
}

function saveReport(reportPath, configuration, results, metrics = null) {
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        configuration,
        metrics,
        results: [...results].sort((a, b) => a.id - b.id),
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    "utf8",
  );
}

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
    dotProduct += vectorA[i] * vectorB[i];
    magnitudeA += vectorA[i] ** 2;
    magnitudeB += vectorB[i] ** 2;
  }

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
};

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
// RETRIEVE CONTEXT
// ========================================

async function retrieveEvaluationContext(userId, message) {
  const chunks = await prisma.ragChunk.findMany({
    where: {
      document: {
        is: {
          userId,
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
  });

  if (chunks.length === 0) {
    return {
      context: "",
      sources: [],
      hasRelevantContext: false,
      metadata: {
        totalChunks: 0,
        semanticCandidates: 0,
        relevantCandidates: 0,
        primaryChunks: 0,
        adjacentChunks: 0,
        selectedChunks: 0,
        totalTokens: 0,
      },
    };
  }

  const intent = detectSearchIntent(message);

  const queryEmbeddings = await generateEmbeddings(
    [message],
    "RETRIEVAL_QUERY",
  );

  const queryVector = queryEmbeddings[0];

  if (!Array.isArray(queryVector) || queryVector.length === 0) {
    throw new Error("Invalid query embedding.");
  }

  const semanticResults = chunks
    .map((chunk) => {
      const semanticScore = cosineSimilarity(queryVector, chunk.embedding);

      return {
        id: chunk.id,
        chunkId: chunk.id,
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        document: chunk.document,
        semanticScore,
        score: semanticScore,
      };
    })
    .sort((a, b) => b.semanticScore - a.semanticScore)
    .slice(0, SEMANTIC_TOP_K);

  const relevantResults = semanticResults.filter(
    (chunk) => chunk.semanticScore >= MIN_SIMILARITY_THRESHOLD,
  );

  const rerankedResults = rerankCandidates(relevantResults, message, intent);

  const rankedResults = rerankedResults.slice(0, FINAL_TOP_K);

  if (rankedResults.length === 0) {
    return {
      context: "",
      sources: [],
      hasRelevantContext: false,
      metadata: {
        totalChunks: chunks.length,
        semanticCandidates: semanticResults.length,
        relevantCandidates: relevantResults.length,
        primaryChunks: 0,
        adjacentChunks: 0,
        selectedChunks: 0,
        totalTokens: 0,
        intent,
      },
    };
  }

  const allChunks = chunks.map((chunk) => ({
    id: chunk.id,
    documentId: chunk.documentId,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    document: chunk.document,
  }));

  const optimizedContext = optimizeContext(rankedResults, allChunks, {
    intent,
    tokenBudget: CONTEXT_TOKEN_BUDGET,
    maxTopK: FINAL_TOP_K,
    expansionLimit: CONTEXT_EXPANSION_LIMIT,
  });

  const selectedChunks = optimizedContext.chunks;

  const sources = selectedChunks.map((chunk, index) => ({
    sourceNumber: index + 1,
    chunkId: chunk.id,
    chunkIndex: chunk.chunkIndex,
    documentId: chunk.document.id,
    documentName: chunk.document.originalName,
    sourceRole: chunk.sourceRole,
  }));

  const context = selectedChunks
    .map((chunk, index) => {
      const sourceRole =
        chunk.sourceRole === "ADJACENT" ? "Konteks tambahan" : "Hasil relevan";

      return `
[Sumber ${index + 1}]
Nama dokumen: ${chunk.document.originalName}
Bagian: ${chunk.chunkIndex + 1}
Jenis konteks: ${sourceRole}
Isi materi:
${chunk.content}
`;
    })
    .join("\n");

  return {
    context,
    sources,
    hasRelevantContext: true,
    metadata: {
      totalChunks: chunks.length,
      semanticCandidates: semanticResults.length,
      relevantCandidates: relevantResults.length,
      primaryChunks: optimizedContext.primaryChunks,
      adjacentChunks: optimizedContext.adjacentChunks,
      selectedChunks: optimizedContext.selectedChunks,
      totalTokens: optimizedContext.totalTokens,
      intent,
    },
  };
}

// ========================================
// GENERATE ANSWER
// ========================================

async function generateEvaluationAnswer(question, context) {
  if (!context) {
    return "Maaf, informasi untuk menjawab pertanyaan tersebut tidak ditemukan atau belum memiliki relevansi yang cukup dalam dokumen pembelajaran yang tersedia.";
  }

  return callGeminiWithRateLimit(
    () =>
      generateAIResponse({
        message: question,
        history: [],
        context,
      }),
    "Generate answer",
  );
}

// ========================================
// FORMAT RESULTS
// ========================================

const formatPercentage = (value) => `${(value * 100).toFixed(2)}%`;

const calculateAverage = (values) => {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

// ========================================
// MAIN EVALUATION
// ========================================

async function runAnswerEvaluation() {
  if (!Number.isSafeInteger(EVALUATION_USER_ID) || EVALUATION_USER_ID <= 0) {
    throw new Error("Set a valid EVALUATION_USER_ID in backend/.env.");
  }

  const user = await prisma.user.findUnique({
    where: {
      id: EVALUATION_USER_ID,
    },
    select: {
      id: true,
      email: true,
    },
  });

  if (!user) {
    throw new Error("Evaluation user was not found.");
  }

  fs.mkdirSync(reportsDirectory, {
    recursive: true,
  });

  const configuration = getReportConfiguration(user.id);

  const previousReport = FORCE_FULL_RUN
    ? null
    : findLatestCompatibleReport(configuration);

  const previousResults = previousReport?.results || [];

  const resultsById = new Map(
    previousResults.map((result) => [result.id, result]),
  );

  const pendingQuestions = evaluationDataset.filter((item) => {
    const previousResult = resultsById.get(item.id);

    return previousResult?.status !== "COMPLETED";
  });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

  const reportPath = path.join(
    reportsDirectory,
    `answer-evaluation-${timestamp}.json`,
  );

  console.log("\n" + OUTPUT_SEPARATOR);
  console.log("EDUMIND AI - ANSWER QUALITY EVALUATION");
  console.log(OUTPUT_SEPARATOR);

  console.log("Evaluation user:", user.email);
  console.log("Total questions:", evaluationDataset.length);
  console.log("Similarity threshold:", MIN_SIMILARITY_THRESHOLD);
  console.log("Context expansion:", CONTEXT_EXPANSION_LIMIT);
  console.log("Evaluation model:", GEMINI_MODEL);

  if (previousReport && !FORCE_FULL_RUN) {
    console.log("\nPrevious report found:");
    console.log(previousReport.reportPath);

    console.log(
      "Previously completed:",
      previousResults.filter((result) => result.status === "COMPLETED").length,
    );

    console.log("Questions to retry:", pendingQuestions.length);
  } else {
    console.log("\nStarting a full evaluation.");
  }

  if (pendingQuestions.length === 0) {
    console.log("\nAll questions have already been completed.");
    console.log(
      "Set EVALUATION_FORCE_FULL_RUN=true in .env to run everything again.",
    );

    return;
  }

  console.log("\nQuestions scheduled for evaluation:");

  console.log(pendingQuestions.map((item) => item.id).join(", "));

  // Simpan checkpoint sebelum mulai.
  saveReport(reportPath, configuration, [...resultsById.values()]);

  for (const item of pendingQuestions) {
    console.log("\n" + "-".repeat(65));
    console.log(`QUESTION ${item.id}/${evaluationDataset.length}`);
    console.log("Question:", item.question);

    try {
      const retrieval = await retrieveEvaluationContext(user.id, item.question);

      const answer = await generateEvaluationAnswer(
        item.question,
        retrieval.context,
      );

      const evaluation = await callGeminiWithRateLimit(
        () =>
          evaluateAnswer({
            question: item.question,
            answer,
            context: retrieval.context,
            expectedKeyPoints: item.expectedKeyPoints || [],
          }),
        "Evaluate answer",
      );

      const result = {
        id: item.id,
        question: item.question,
        intent: item.intent,
        status: "COMPLETED",
        answer,
        sources: retrieval.sources,
        retrieval: retrieval.metadata,
        evaluation,
      };

      resultsById.set(item.id, result);

      console.log("\nRetrieval:");
      console.log("Primary chunks:", retrieval.metadata.primaryChunks);
      console.log("Adjacent chunks:", retrieval.metadata.adjacentChunks);
      console.log("Total tokens:", retrieval.metadata.totalTokens);

      console.log("\nEvaluation:");

      console.log(
        "Faithfulness:",
        formatPercentage(evaluation.scores.faithfulness),
      );

      console.log(
        "Answer Relevance:",
        formatPercentage(evaluation.scores.answerRelevance),
      );

      console.log(
        "Completeness:",
        formatPercentage(evaluation.scores.completeness),
      );

      console.log(
        "Citation Accuracy:",
        formatPercentage(evaluation.scores.citationAccuracy),
      );

      console.log("Overall:", formatPercentage(evaluation.overallScore));
    } catch (error) {
      console.error("Evaluation failed:", error.message);

      resultsById.set(item.id, {
        id: item.id,
        question: item.question,
        intent: item.intent,
        status: "FAILED",
        error: error.message,
      });
    }

    // Simpan checkpoint setelah setiap pertanyaan,
    // sehingga hasil tidak hilang jika proses terhenti.
    saveReport(reportPath, configuration, [...resultsById.values()]);
  }

  // ========================================
  // AGGREGATE METRICS
  // ========================================

  const finalResults = evaluationDataset
    .map((item) => resultsById.get(item.id))
    .filter(Boolean);

  const completedResults = finalResults.filter(
    (result) => result.status === "COMPLETED",
  );

  const failedResults = finalResults.filter(
    (result) => result.status === "FAILED",
  );

  const metrics = {
    totalQuestions: evaluationDataset.length,
    completed: completedResults.length,
    failed: failedResults.length,

    faithfulness: calculateAverage(
      completedResults.map((result) => result.evaluation.scores.faithfulness),
    ),

    answerRelevance: calculateAverage(
      completedResults.map(
        (result) => result.evaluation.scores.answerRelevance,
      ),
    ),

    completeness: calculateAverage(
      completedResults.map((result) => result.evaluation.scores.completeness),
    ),

    citationAccuracy: calculateAverage(
      completedResults.map(
        (result) => result.evaluation.scores.citationAccuracy,
      ),
    ),

    overallScore: calculateAverage(
      completedResults.map((result) => result.evaluation.overallScore),
    ),
  };

  console.log("\n" + OUTPUT_SEPARATOR);
  console.log("FINAL ANSWER QUALITY REPORT");
  console.log(OUTPUT_SEPARATOR);

  console.log("Total questions:", metrics.totalQuestions);
  console.log("Completed:", metrics.completed);
  console.log("Failed:", metrics.failed);

  console.log("\nAVERAGE SCORES");

  console.log("Faithfulness:", formatPercentage(metrics.faithfulness));

  console.log("Answer Relevance:", formatPercentage(metrics.answerRelevance));

  console.log("Completeness:", formatPercentage(metrics.completeness));

  console.log("Citation Accuracy:", formatPercentage(metrics.citationAccuracy));

  console.log("Overall Score:", formatPercentage(metrics.overallScore));

  // ========================================
  // SAVE FINAL REPORT
  // ========================================

  saveReport(reportPath, configuration, finalResults, metrics);

  console.log("\nReport saved:");
  console.log(reportPath);

  console.log("\n" + OUTPUT_SEPARATOR);
  console.log("EVALUATION FINISHED");
  console.log(OUTPUT_SEPARATOR);

  if (failedResults.length > 0) {
    console.log("\nFailed question IDs:");

    console.log(failedResults.map((result) => result.id).join(", "));

    console.log("\nRun the script again to retry only the failed questions.");
  } else {
    console.log("\nAll evaluation questions completed successfully.");
  }
}

// ========================================
// EXECUTION
// ========================================

runAnswerEvaluation()
  .catch((error) => {
    console.error("\nAnswer Evaluation Error:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
