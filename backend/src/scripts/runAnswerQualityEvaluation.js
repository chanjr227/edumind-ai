require("dotenv").config();

const fs = require("fs");
const path = require("path");

const prisma = require("../config/prisma");

const evaluationDataset = require("../services/rag/evaluationDataset");

const { generateEmbeddings } = require("../services/rag/embeddingService");
const { rerankCandidates } = require("../services/rag/rerankingService");
const { optimizeContext } = require("../services/rag/contextOptimizer");
const { generateAIResponse } = require("../services/aiService");

// ========================================
// CONFIGURATION
// ========================================

const USER_ID = Number(process.env.EVALUATION_USER_ID);

const SEMANTIC_TOP_K = 20;
const FINAL_TOP_K = 5;

const MIN_SIMILARITY_THRESHOLD = 0.65;
const TOKEN_BUDGET = 3000;

const SCENARIOS = [
  { name: "A_WITHOUT_EXPANSION", expansionLimit: 0 },
  { name: "B_EXPANSION_1", expansionLimit: 1 },
];

const MAX_QUERIES = 15;

// Rate limit protection.
// 5500 ms ~= 10.9 requests per minute.
const REQUEST_INTERVAL_MS = 5500;

// Maximum retries after HTTP 429.
const MAX_RETRIES = 5;

// Fallback retry delay when Gemini does not provide retry information.
const DEFAULT_RETRY_DELAY_MS = 10000;

const OUTPUT_PATH = path.join(__dirname, "answer-quality-results.json");

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

// ========================================
// VALIDATION
// ========================================

if (!Number.isSafeInteger(USER_ID) || USER_ID <= 0) {
  throw new Error("Invalid EVALUATION_USER_ID.");
}

// ========================================
// RATE LIMIT STATE
// ========================================

let lastGenerationRequestAt = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForRequestInterval = async () => {
  const elapsed = Date.now() - lastGenerationRequestAt;

  const remaining = REQUEST_INTERVAL_MS - elapsed;

  if (remaining > 0) {
    console.log(
      `Rate limit protection: waiting ${(remaining / 1000).toFixed(1)}s...`,
    );

    await sleep(remaining);
  }
};

// ========================================
// ERROR HELPERS
// ========================================

const isRateLimitError = (error) => {
  if (!error) return false;

  const message = String(error.message || "");

  return (
    error.status === 429 ||
    error.code === 429 ||
    /RESOURCE_EXHAUSTED/i.test(message) ||
    /\b429\b/.test(message)
  );
};

const extractRetryDelay = (error) => {
  if (!error) return DEFAULT_RETRY_DELAY_MS;

  const message = String(error.message || "");

  // Try extracting structured Gemini error information.
  try {
    const jsonStart = message.indexOf('{"error"');

    if (jsonStart !== -1) {
      const parsed = JSON.parse(message.slice(jsonStart));

      const details = parsed.error?.details || [];

      const retryInfo = details.find((detail) =>
        String(detail["@type"] || "").endsWith("RetryInfo"),
      );

      if (retryInfo?.retryDelay) {
        const match = String(retryInfo.retryDelay).match(/^([\d.]+)s$/);

        if (match) {
          return Math.ceil(Number(match[1]) * 1000) + 1000;
        }
      }
    }
  } catch {
    // Continue with text-based extraction.
  }

  // Example: Please retry in 59.6s.
  const retryMatch = message.match(/retry in\s+([\d.]+)\s*s/i);

  if (retryMatch) {
    return Math.ceil(Number(retryMatch[1]) * 1000) + 1000;
  }

  return DEFAULT_RETRY_DELAY_MS;
};

// ========================================
// GENERATE WITH RETRY
// ========================================

const generateWithRetry = async (payload) => {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    await waitForRequestInterval();

    // Record the actual request time.
    lastGenerationRequestAt = Date.now();

    try {
      return await generateAIResponse(payload);
    } catch (error) {
      if (!isRateLimitError(error)) {
        throw error;
      }

      if (attempt >= MAX_RETRIES) {
        console.error(
          `Rate limit retry exhausted after ${MAX_RETRIES} retries.`,
        );

        throw error;
      }

      const retryDelay = extractRetryDelay(error);

      console.warn("\nGemini rate limit detected.");
      console.warn(`Attempt: ${attempt + 1}/${MAX_RETRIES}`);
      console.warn(
        `Retrying after ${(retryDelay / 1000).toFixed(1)} seconds...`,
      );

      await sleep(retryDelay);
    }
  }

  throw new Error("Generation failed after all retry attempts.");
};

// ========================================
// COSINE SIMILARITY
// ========================================

const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magnitudeA += a[i] ** 2;
    magnitudeB += b[i] ** 2;
  }

  if (!magnitudeA || !magnitudeB) return 0;

  return dot / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
};

// ========================================
// BUILD CONTEXT
// ========================================

const buildContext = (chunks) => {
  return chunks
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
};

// ========================================
// RETRIEVE PRIMARY CANDIDATES
// ========================================

const retrievePrimaryCandidates = (chunks, query, queryEmbedding, intent) => {
  const semanticResults = chunks
    .map((chunk) => ({
      id: chunk.id,
      chunkId: chunk.id,
      documentId: chunk.documentId,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      document: chunk.document,
      semanticScore: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .sort((a, b) => b.semanticScore - a.semanticScore)
    .slice(0, SEMANTIC_TOP_K);

  const relevantResults = semanticResults.filter(
    (chunk) => chunk.semanticScore >= MIN_SIMILARITY_THRESHOLD,
  );

  return rerankCandidates(relevantResults, query, intent).slice(0, FINAL_TOP_K);
};

// ========================================
// GENERATE SCENARIO ANSWER
// ========================================

const generateScenarioAnswer = async (
  item,
  rankedChunks,
  allChunks,
  scenario,
) => {
  const optimized = optimizeContext(rankedChunks, allChunks, {
    intent: item.intent,
    tokenBudget: TOKEN_BUDGET,
    maxTopK: FINAL_TOP_K,
    expansionLimit: scenario.expansionLimit,
  });

  const metrics = {
    primaryChunks: optimized.primaryChunks,
    adjacentChunks: optimized.adjacentChunks,
    selectedChunks: optimized.selectedChunks,
    totalTokens: optimized.totalTokens,
  };

  if (optimized.chunks.length === 0) {
    return {
      status: "FAILED",
      answer: null,
      error: "No context selected.",
      sources: [],
      metrics,
    };
  }

  const context = buildContext(optimized.chunks);

  const sources = optimized.chunks.map((chunk, index) => ({
    sourceNumber: index + 1,
    chunkId: chunk.id,
    chunkIndex: chunk.chunkIndex,
    sourceRole: chunk.sourceRole,
    documentName: chunk.document.originalName,
  }));

  try {
    const answer = await generateWithRetry({
      message: item.query,
      history: [],
      context,
    });

    return {
      status: "COMPLETED",
      answer,
      error: null,
      sources,
      metrics,
    };
  } catch (error) {
    return {
      status: "FAILED",
      answer: null,
      error: error.message,
      sources,
      metrics,
    };
  }
};

// ========================================
// LOAD EXISTING RESULTS
// ========================================

const loadExistingResults = () => {
  if (!fs.existsSync(OUTPUT_PATH)) {
    console.log("\nNo previous evaluation results found.");

    return [];
  }

  try {
    const saved = JSON.parse(fs.readFileSync(OUTPUT_PATH, "utf8"));

    if (saved.userId !== USER_ID || !Array.isArray(saved.results)) {
      throw new Error(
        "Existing evaluation results have incompatible metadata.",
      );
    }

    console.log("\nPrevious evaluation results found.");
    console.log(`Saved queries: ${saved.results.length}`);

    return saved.results;
  } catch (error) {
    console.error(
      "\nUnable to load previous evaluation results:",
      error.message,
    );

    throw error;
  }
};

// ========================================
// SAVE RESULTS
// ========================================

const saveResults = (results) => {
  const output = {
    generatedAt: new Date().toISOString(),
    userId: USER_ID,
    model: MODEL,

    configuration: {
      threshold: MIN_SIMILARITY_THRESHOLD,
      semanticTopK: SEMANTIC_TOP_K,
      finalTopK: FINAL_TOP_K,
      tokenBudget: TOKEN_BUDGET,
      scenarios: SCENARIOS,
    },

    results,
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2), "utf8");
};

// ========================================
// RESULT HELPERS
// ========================================

const findExistingQuery = (results, queryId) => {
  return results.find((result) => result.queryId === queryId);
};

const isScenarioCompleted = (queryResult, scenarioName) => {
  const scenario = queryResult?.scenarios?.[scenarioName];

  return (
    scenario?.status === "COMPLETED" &&
    typeof scenario.answer === "string" &&
    scenario.answer.length > 0
  );
};

const countGeneratedAnswers = (results) => {
  return results.reduce((count, item) => {
    return (
      count +
      SCENARIOS.filter((scenario) => isScenarioCompleted(item, scenario.name))
        .length
    );
  }, 0);
};

// ========================================
// MAIN EVALUATION
// ========================================

const runEvaluation = async () => {
  try {
    console.log("========================================");
    console.log("EDUMIND AI - ANSWER QUALITY EVALUATION");
    console.log("========================================");

    console.log(`User ID: ${USER_ID}`);
    console.log(`Dataset size: ${evaluationDataset.length}`);
    console.log(`Maximum queries: ${MAX_QUERIES}`);
    console.log(`Gemini model: ${MODEL}`);
    console.log(`Request interval: ${REQUEST_INTERVAL_MS / 1000}s`);
    console.log(`Maximum retries: ${MAX_RETRIES}`);

    const dataset = evaluationDataset.slice(0, MAX_QUERIES);

    // ========================================
    // LOAD PREVIOUS RESULTS
    // ========================================

    const results = loadExistingResults();

    // ========================================
    // LOAD USER DOCUMENTS
    // ========================================

    const chunks = await prisma.ragChunk.findMany({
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

    if (!chunks.length) {
      throw new Error("No READY chunks found.");
    }

    console.log(`Available chunks: ${chunks.length}`);

    // ========================================
    // DETERMINE PENDING WORK
    // ========================================

    const pendingItems = dataset.filter((item) => {
      const existing = findExistingQuery(results, item.id);

      return SCENARIOS.some(
        (scenario) => !isScenarioCompleted(existing, scenario.name),
      );
    });

    console.log(`\nPending queries: ${pendingItems.length}`);

    console.log(
      `Already generated answers: ${countGeneratedAnswers(results)}/${dataset.length * SCENARIOS.length}`,
    );

    if (pendingItems.length === 0) {
      console.log("\nAll evaluation scenarios are already completed.");
      return;
    }

    // ========================================
    // GENERATE EMBEDDINGS FOR PENDING QUERIES
    // ========================================

    console.log("\nGenerating embeddings for pending queries...");

    const pendingEmbeddings = await generateEmbeddings(
      pendingItems.map((item) => item.query),
      "RETRIEVAL_QUERY",
    );

    if (pendingEmbeddings.length !== pendingItems.length) {
      throw new Error("Incomplete query embeddings.");
    }

    const embeddingMap = new Map();

    pendingItems.forEach((item, index) => {
      embeddingMap.set(item.id, pendingEmbeddings[index]);
    });

    // ========================================
    // RUN A/B EVALUATION
    // ========================================

    for (let i = 0; i < pendingItems.length; i++) {
      const item = pendingItems[i];

      console.log("\n========================================");
      console.log(`QUERY ${i + 1}/${pendingItems.length}`);
      console.log("========================================");
      console.log(item.query);

      let queryResult = findExistingQuery(results, item.id);

      if (!queryResult) {
        queryResult = {
          queryId: item.id,
          query: item.query,
          intent: item.intent,
          expectedRelevantChunkIds: item.relevantChunkIds,
          scenarios: {},
        };

        results.push(queryResult);
      }

      const rankedChunks = retrievePrimaryCandidates(
        chunks,
        item.query,
        embeddingMap.get(item.id),
        item.intent,
      );

      console.log(`Primary candidates: ${rankedChunks.length}`);

      // Save query metadata before generation.
      saveResults(results);

      for (const scenario of SCENARIOS) {
        if (isScenarioCompleted(queryResult, scenario.name)) {
          console.log(`\nSkipping ${scenario.name}: already completed.`);

          continue;
        }

        console.log(`\nGenerating ${scenario.name}...`);

        const result = await generateScenarioAnswer(
          item,
          rankedChunks,
          chunks,
          scenario,
        );

        queryResult.scenarios[scenario.name] = result;

        console.log(
          `Primary: ${result.metrics.primaryChunks ?? 0}, ` +
            `Adjacent: ${result.metrics.adjacentChunks ?? 0}, ` +
            `Tokens: ${result.metrics.totalTokens ?? 0}`,
        );

        if (result.error) {
          console.error(`Generation error: ${result.error}`);
        } else {
          console.log(`Answer length: ${result.answer.length} characters`);
        }

        // Save immediately after each scenario.
        saveResults(results);

        console.log("Progress saved:", OUTPUT_PATH);
      }
    }

    // ========================================
    // SUMMARY
    // ========================================

    const generatedAnswers = countGeneratedAnswers(results);

    const failedScenarios = results.reduce(
      (count, item) =>
        count +
        SCENARIOS.filter((scenario) => {
          const result = item.scenarios?.[scenario.name];

          return result && result.status !== "COMPLETED";
        }).length,
      0,
    );

    console.log("\n========================================");
    console.log("ANSWER QUALITY EVALUATION SUMMARY");
    console.log("========================================");

    console.log(`Dataset queries: ${dataset.length}`);
    console.log(
      `Generated answers: ${generatedAnswers}/${dataset.length * SCENARIOS.length}`,
    );
    console.log(`Failed scenarios: ${failedScenarios}`);

    if (generatedAnswers === dataset.length * SCENARIOS.length) {
      console.log("\nAll evaluation scenarios completed.");
    } else {
      console.log(
        "\nSome scenarios are still pending. Run the script again to resume.",
      );
    }

    console.log("\nOutput:", OUTPUT_PATH);
  } finally {
    await prisma.$disconnect();
  }
};

// ========================================
// EXECUTE
// ========================================

runEvaluation().catch((error) => {
  console.error("\nANSWER QUALITY EVALUATION FAILED:");
  console.error(error);

  process.exitCode = 1;
});
