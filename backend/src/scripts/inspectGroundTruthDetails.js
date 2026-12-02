require("dotenv").config();

const prisma = require("../config/prisma");

const main = async () => {
  try {
    const userId = Number(process.env.EVALUATION_USER_ID);

    const targetIds = [10, 11, 15, 16];

    const chunks = await prisma.ragChunk.findMany({
      where: {
        id: { in: targetIds },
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

    for (const chunk of chunks) {
      console.log("\n========================================");
      console.log(`CHUNK ID: ${chunk.id}`);
      console.log(`CHUNK INDEX: ${chunk.chunkIndex}`);
      console.log(`DOCUMENT: ${chunk.document.originalName}`);
      console.log("========================================");
      console.log(chunk.content);
    }
  } catch (error) {
    console.error("Inspection failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
