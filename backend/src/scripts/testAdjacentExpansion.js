const {
  expandAdjacentChunks,
  removeDuplicateChunks,
  orderContextChunks,
} = require("../services/rag/contextOptimizer");

const allChunks = [
  {
    id: 3,
    documentId: 1,
    chunkIndex: 2,
    content: "Penjelasan konektivitas perangkat IoT.",
  },
  {
    id: 4,
    documentId: 1,
    chunkIndex: 3,
    content: "Edge Computing memproses data secara lokal.",
  },
  {
    id: 5,
    documentId: 1,
    chunkIndex: 4,
    content: "Cloud Computing memproses data melalui server pusat.",
  },
  {
    id: 6,
    documentId: 1,
    chunkIndex: 5,
    content: "Data cloud dapat digunakan untuk analisis skala besar.",
  },
];

const rankedChunks = [
  {
    ...allChunks[1],
    semanticScore: 0.9,
    rerankScore: 0.88,
  },
  {
    ...allChunks[2],
    semanticScore: 0.85,
    rerankScore: 0.83,
  },
];

const main = () => {
  console.log("========================================");
  console.log("ADJACENT EXPANSION REGRESSION TEST");
  console.log("========================================");

  const expanded = expandAdjacentChunks(rankedChunks, allChunks, {
    expansionLimit: 2,
  });

  const unique = removeDuplicateChunks(expanded);
  const ordered = orderContextChunks(unique);

  console.log("\nExpanded chunks:", expanded.length);
  console.log("Unique chunks:", unique.length);

  console.log("\n===== EXPANSION RESULTS =====");

  for (const chunk of ordered) {
    console.log(
      `ID: ${chunk.id} | Index: ${chunk.chunkIndex} | Role: ${chunk.sourceRole} | Parent: ${chunk.parentChunkId}`,
    );
  }

  const duplicatePositions = new Set();
  let hasDuplicate = false;

  for (const chunk of expanded) {
    const key = `${chunk.documentId}:${chunk.chunkIndex}`;

    if (duplicatePositions.has(key)) {
      hasDuplicate = true;
      break;
    }

    duplicatePositions.add(key);
  }

  console.log("\n===== ASSERTIONS =====");

  console.log(
    hasDuplicate
      ? "FAIL: Duplicate chunk positions found."
      : "PASS: No duplicate chunk positions.",
  );

  const expectedIds = [4, 3, 5, 6];

  const actualIds = ordered.map((chunk) => chunk.id);

  console.log(
    JSON.stringify(actualIds) === JSON.stringify(expectedIds)
      ? "PASS: Primary and adjacent chunks are correctly ordered."
      : "FAIL: Unexpected chunk ordering.",
  );

  const adjacentWithoutScore = expanded
    .filter((chunk) => chunk.sourceRole === "ADJACENT")
    .every((chunk) => chunk.score === null);

  console.log(
    adjacentWithoutScore
      ? "PASS: Adjacent chunks do not have independent relevance scores."
      : "FAIL: Unexpected adjacent relevance score.",
  );

  if (
    hasDuplicate ||
    JSON.stringify(actualIds) !== JSON.stringify(expectedIds) ||
    !adjacentWithoutScore
  ) {
    process.exitCode = 1;
  }

  console.log("\n========================================");
  console.log("TEST COMPLETED");
  console.log("========================================");
};

main();
