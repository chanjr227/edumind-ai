require("dotenv").config();

const prisma = require("../config/prisma");

const chunkIds = [7];

const main = async () => {
  try {
    const chunks = await prisma.ragChunk.findMany({
      where: {
        id: {
          in: chunkIds,
        },
        document: {
          userId: 1,
          status: "READY",
        },
      },
      select: {
        id: true,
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

    console.log("========================================");
    console.log("ROBUSTNESS CHUNK INSPECTION");
    console.log("========================================");

    for (const chunk of chunks) {
      console.log(`\nChunk ID: ${chunk.id}`);
      console.log(`Chunk Index: ${chunk.chunkIndex}`);
      console.log(`Document: ${chunk.document.originalName}`);
      console.log("----------------------------------------");
      console.log(chunk.content);
      console.log("----------------------------------------");
    }

    if (chunks.length === 0) {
      console.log("No matching chunks found.");
    }
  } catch (error) {
    console.error("Inspection failed:", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
