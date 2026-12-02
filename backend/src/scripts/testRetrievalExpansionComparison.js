require("dotenv").config();

const prisma = require("../config/prisma");
const { generateEmbeddings } = require("../services/rag/embeddingService");
const { optimizeContext } = require("../services/rag/contextOptimizer");
const { rerankCandidates } = require("../services/rag/rerankingService");

// ========================================
// CONFIGURATION
// ========================================

const QUERY =
  "Bagaimana perbandingan pemrosesan data secara lokal dengan pemrosesan melalui cloud?";

const SEMANTIC_TOP_K = 20;
const FINAL_TOP_K = 5;

const TOKEN_BUDGET = 3000;
const SIMILARITY_THRESHOLD = 0.65;

// ========================================
// COSINE SIMILARITY
// ========================================

const cosineSimilarity = (a, b) => {
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    a.length === 0 ||
    a.length !== b.length
  ) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    if (
      typeof a[i] !== "number" ||
      typeof b[i] !== "number" ||
      !Number.isFinite(a[i]) ||
      !Number.isFinite(b[i])
    ) {
      return 0;
    }

    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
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
// FORMAT RESULTS
// ========================================

const printScenario = (name, result) => {
  console.log(`\n========================================`);
  console.log(name);
  console.log(`========================================`);

  console.log("Primary chunks:", result.primaryChunks);
  console.log("Adjacent chunks:", result.adjacentChunks);
  console.log("Selected chunks:", result.selectedChunks);
  console.log("Total tokens:", result.totalTokens);
  console.log("Remaining tokens:", result.remainingTokens);

  console.log("\nSelected context:");

  for (const chunk of result.chunks) {
    console.log("----------------------------------------");

    console.log(`Chunk ID: ${chunk.id}`);
    console.log(`Document ID: ${chunk.documentId}`);
    console.log(`Chunk Index: ${chunk.chunkIndex}`);
    console.log(`Role: ${chunk.sourceRole}`);

    console.log(
      `Semantic Score: ${
        typeof chunk.semanticScore === "number"
          ? chunk.semanticScore.toFixed(6)
          : "N/A"
      }`,
    );

    console.log(
      `Rerank Score: ${
        typeof chunk.rerankScore === "number"
          ? chunk.rerankScore.toFixed(6)
          : "N/A"
      }`,
    );

    console.log(`Estimated Tokens: ${chunk.estimatedTokens}`);
    console.log(`Content: ${chunk.content}`);
  }

  console.log("----------------------------------------");

  const combinedContent = result.chunks
    .map((chunk) => chunk.content)
    .join(" ")
    .toLowerCase();

  const normalizedContent = combinedContent.replace(/\s+/g, "");

  const hasEdgeComputing = normalizedContent.includes("edgecomputing");

  const hasCloudComputing = normalizedContent.includes("cloudcomputing");

  console.log("\n===== CONTENT COVERAGE =====");

  console.log(`Edge Computing: ${hasEdgeComputing ? "FOUND" : "NOT FOUND"}`);

  console.log(`Cloud Computing: ${hasCloudComputing ? "FOUND" : "NOT FOUND"}`);

  return {
    chunkIds: result.chunks.map((chunk) => chunk.id),
    primaryIds: result.chunks
      .filter((chunk) => chunk.sourceRole === "PRIMARY")
      .map((chunk) => chunk.id),
    adjacentIds: result.chunks
      .filter((chunk) => chunk.sourceRole === "ADJACENT")
      .map((chunk) => chunk.id),
    totalTokens: result.totalTokens,
    hasEdgeComputing,
    hasCloudComputing,
  };
};

// ========================================
// MAIN
// ========================================

const main = async () => {
  try {
    const userId = Number(process.env.EVALUATION_USER_ID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Invalid EVALUATION_USER_ID.");
    }

    console.log("========================================");
    console.log("RETRIEVAL EXPANSION COMPARISON");
    console.log("========================================");

    console.log("User ID:", userId);
    console.log("Query:", QUERY);
    console.log("Threshold:", SIMILARITY_THRESHOLD);
    console.log("Semantic Top-K:", SEMANTIC_TOP_K);
    console.log("Final Top-K:", FINAL_TOP_K);

    // ========================================
    // 1. LOAD USER DOCUMENT CHUNKS
    // ========================================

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
      throw new Error("No READY document chunks found.");
    }

    console.log("\nTotal available chunks:", chunks.length);

    // ========================================
    // 2. GENERATE QUERY EMBEDDING
    // ========================================

    console.log("\nGenerating query embedding...");

    const [queryVector] = await generateEmbeddings([QUERY], "RETRIEVAL_QUERY");

    if (!Array.isArray(queryVector) || queryVector.length === 0) {
      throw new Error("Invalid query embedding.");
    }

    // ========================================
    // 3. SEMANTIC RETRIEVAL
    // ========================================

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

    // ========================================
    // 4. APPLY THRESHOLD
    // ========================================

    const relevantResults = semanticResults.filter(
      (chunk) => chunk.semanticScore >= SIMILARITY_THRESHOLD,
    );

    console.log("\nSemantic candidates:", semanticResults.length);
    console.log("Candidates passing threshold:", relevantResults.length);

    // ========================================
    // 5. RERANKING
    // ========================================

    const intent = detectSearchIntent(QUERY);

    console.log("Detected intent:", intent);

    const rerankedResults = rerankCandidates(relevantResults, QUERY, intent);

    const rankedResults = rerankedResults.slice(0, FINAL_TOP_K);

    console.log("Final primary candidates:", rankedResults.length);

    console.log("\n===== PRIMARY RANKING =====");

    rankedResults.forEach((chunk, index) => {
      console.log({
        rank: index + 1,
        chunkId: chunk.id,
        chunkIndex: chunk.chunkIndex,
        semanticScore: chunk.semanticScore.toFixed(6),
        rerankScore: chunk.rerankScore.toFixed(6),
      });
    });

    if (rankedResults.length === 0) {
      console.log("\nNo candidates passed the threshold.");
      return;
    }

    // ========================================
    // 6. PREPARE ALL CHUNKS
    // ========================================

    const allChunks = chunks.map((chunk) => ({
      id: chunk.id,
      documentId: chunk.documentId,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      document: chunk.document,
    }));

    const options = {
      intent,
      tokenBudget: TOKEN_BUDGET,
      maxTopK: FINAL_TOP_K,
    };

    // ========================================
    // 7. SCENARIO A: WITHOUT EXPANSION
    // ========================================

    const withoutExpansion = optimizeContext(rankedResults, allChunks, {
      ...options,
      expansionLimit: 0,
    });

    // ========================================
    // 8. SCENARIO B: WITH EXPANSION
    // ========================================

    const withExpansion = optimizeContext(rankedResults, allChunks, {
      ...options,
      expansionLimit: 2,
    });

    // ========================================
    // 9. PRINT BOTH SCENARIOS
    // ========================================

    const scenarioA = printScenario(
      "SCENARIO A - WITHOUT ADJACENT EXPANSION",
      withoutExpansion,
    );

    const scenarioB = printScenario(
      "SCENARIO B - WITH ADJACENT EXPANSION",
      withExpansion,
    );

    // ========================================
    // 10. COMPARE RESULTS
    // ========================================

    console.log("\n========================================");
    console.log("FINAL COMPARISON");
    console.log("========================================");

    console.table([
      {
        Metric: "Primary Chunks",
        WithoutExpansion: withoutExpansion.primaryChunks,
        WithExpansion: withExpansion.primaryChunks,
      },
      {
        Metric: "Adjacent Chunks",
        WithoutExpansion: withoutExpansion.adjacentChunks,
        WithExpansion: withExpansion.adjacentChunks,
      },
      {
        Metric: "Selected Chunks",
        WithoutExpansion: withoutExpansion.selectedChunks,
        WithExpansion: withExpansion.selectedChunks,
      },
      {
        Metric: "Estimated Tokens",
        WithoutExpansion: withoutExpansion.totalTokens,
        WithExpansion: withExpansion.totalTokens,
      },
      {
        Metric: "Edge Computing",
        WithoutExpansion: scenarioA.hasEdgeComputing,
        WithExpansion: scenarioB.hasEdgeComputing,
      },
      {
        Metric: "Cloud Computing",
        WithoutExpansion: scenarioA.hasCloudComputing,
        WithExpansion: scenarioB.hasCloudComputing,
      },
    ]);

    // ========================================
    // 11. ASSERTIONS
    // ========================================

    console.log("\n========================================");
    console.log("REGRESSION ASSERTIONS");
    console.log("========================================");

    const samePrimaryChunks =
      JSON.stringify(scenarioA.primaryIds) ===
      JSON.stringify(scenarioB.primaryIds);

    console.log(
      samePrimaryChunks
        ? "PASS: Primary chunks are preserved."
        : "FAIL: Primary chunks differ between scenarios.",
    );

    const noExpansionHasNoAdjacent = withoutExpansion.adjacentChunks === 0;

    console.log(
      noExpansionHasNoAdjacent
        ? "PASS: Scenario A contains no adjacent chunks."
        : "FAIL: Scenario A unexpectedly contains adjacent chunks.",
    );

    const expansionHasNoPrimaryLoss =
      scenarioB.primaryIds.length === rankedResults.length;

    console.log(
      expansionHasNoPrimaryLoss
        ? "PASS: Scenario B preserves all primary candidates."
        : "FAIL: Scenario B lost one or more primary candidates.",
    );

    const expansionAddsContext =
      withExpansion.selectedChunks >= withoutExpansion.selectedChunks;

    console.log(
      expansionAddsContext
        ? "PASS: Expansion does not reduce selected chunk count."
        : "FAIL: Expansion unexpectedly reduced selected chunk count.",
    );

    if (
      !samePrimaryChunks ||
      !noExpansionHasNoAdjacent ||
      !expansionHasNoPrimaryLoss ||
      !expansionAddsContext
    ) {
      process.exitCode = 1;
    }

    console.log("\n========================================");
    console.log("COMPARISON COMPLETED");
    console.log("========================================");
  } catch (error) {
    console.error("\nComparison failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
