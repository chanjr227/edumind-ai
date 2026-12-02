require("dotenv").config();

const prisma = require("../config/prisma");
const evaluationDataset = require("../services/rag/evaluationDataset");

const main = async () => {
  try {
    const userId = Number(process.env.EVALUATION_USER_ID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Invalid EVALUATION_USER_ID in .env");
    }

    const rows = await prisma.ragChunk.findMany({
      where: {
        document: {
          is: {
            userId,
            status: "READY",
          },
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
      orderBy: {
        id: "asc",
      },
    });

    const chunkMap = new Map(rows.map((chunk) => [chunk.id, chunk]));

    console.log("\n========================================");
    console.log("EDUMIND AI - GROUND TRUTH VALIDATION");
    console.log("========================================");

    console.log("User ID:", userId);
    console.log("Available chunks:", rows.length);
    console.log("Evaluation questions:", evaluationDataset.length);

    let totalReferences = 0;
    let validReferences = 0;
    let missingReferences = 0;

    for (const item of evaluationDataset) {
      console.log(`\nQ${item.id}: ${item.query}`);
      console.log("Intent:", item.intent);

      for (const chunkId of item.relevantChunkIds) {
        totalReferences++;

        const chunk = chunkMap.get(chunkId);

        if (!chunk) {
          missingReferences++;

          console.log(`  MISSING: Chunk ID ${chunkId}`);
          continue;
        }

        validReferences++;

        console.log({
          id: chunk.id,
          documentId: chunk.documentId,
          chunkIndex: chunk.chunkIndex,
          document: chunk.document.originalName,
          preview: chunk.content.slice(0, 180),
        });
      }
    }

    console.log("\n========================================");
    console.log("VALIDATION SUMMARY");
    console.log("========================================");

    console.log("Total references:", totalReferences);
    console.log("Valid references:", validReferences);
    console.log("Missing references:", missingReferences);

    console.log(
      missingReferences === 0
        ? "PASS: All referenced chunk IDs exist."
        : "FAIL: Some referenced chunk IDs are unavailable.",
    );
  } catch (error) {
    console.error("\nValidation failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
