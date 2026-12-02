require("dotenv").config();

const prisma = require("../config/prisma");
const { generateEmbeddings } = require("../services/rag/embeddingService");

const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

const main = async () => {
  try {
    const userId = Number(process.env.EVALUATION_USER_ID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Invalid EVALUATION_USER_ID.");
    }

    const query =
      "Bagaimana perbandingan pemrosesan data secara lokal dengan pemrosesan melalui cloud?";

    console.log("Generating query embedding...");

    const [queryEmbedding] = await generateEmbeddings(
      [query],
      "RETRIEVAL_QUERY",
    );

    const chunks = await prisma.ragChunk.findMany({
      where: {
        document: {
          userId,
          status: "READY",
        },
      },
      select: {
        id: true,
        chunkIndex: true,
        content: true,
        embedding: true,
        document: {
          select: {
            originalName: true,
          },
        },
      },
    });

    const ranked = chunks
      .map((chunk) => ({
        ...chunk,
        similarity: cosineSimilarity(queryEmbedding, chunk.embedding),
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 5);

    console.log("\n========================================");
    console.log("Q4 - TOP 5 CHUNK INSPECTION");
    console.log("========================================");

    for (const chunk of ranked) {
      console.log(`\nChunk ID: ${chunk.id}`);
      console.log(`Chunk Index: ${chunk.chunkIndex}`);
      console.log(`Similarity: ${chunk.similarity.toFixed(6)}`);
      console.log(`Document: ${chunk.document.originalName}`);
      console.log("----------------------------------------");
      console.log(chunk.content);
      console.log("----------------------------------------");
    }
  } catch (error) {
    console.error("Inspection failed:", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
