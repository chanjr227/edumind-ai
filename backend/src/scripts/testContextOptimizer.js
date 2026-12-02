const { optimizeContext } = require("../services/rag/contextOptimizer");

const allChunks = [
  {
    id: 1,
    documentId: 1,
    chunkIndex: 0,
    content:
      "Internet of Things adalah konsep perangkat yang saling terhubung melalui internet untuk bertukar data.",
  },
  {
    id: 2,
    documentId: 1,
    chunkIndex: 1,
    content:
      "Sensor dan aktuator merupakan komponen utama dalam sistem Internet of Things.",
  },
  {
    id: 3,
    documentId: 1,
    chunkIndex: 2,
    content:
      "Konektivitas menghubungkan perangkat IoT melalui WiFi, Bluetooth, dan Zigbee.",
  },
  {
    id: 4,
    documentId: 1,
    chunkIndex: 3,
    content:
      "Pemrosesan data mengubah informasi sensor menjadi keputusan yang berguna.",
  },
  {
    id: 5,
    documentId: 1,
    chunkIndex: 4,
    content: "Smart home merupakan salah satu penerapan Internet of Things.",
  },
  {
    id: 6,
    documentId: 1,
    chunkIndex: 5,
    content: "Smart home merupakan salah satu penerapan Internet of Things.",
  },
];

const rankedChunks = [
  {
    chunkId: 5,
    chunkIndex: 4,
    content: allChunks[4].content,
    document: {
      id: 1,
      originalName: "test-material.pdf",
    },
    score: 0.95,
  },
  {
    chunkId: 2,
    chunkIndex: 1,
    content: allChunks[1].content,
    document: {
      id: 1,
      originalName: "test-material.pdf",
    },
    score: 0.89,
  },
];

const result = optimizeContext(rankedChunks, allChunks, {
  intent: "EXAMPLES",
  tokenBudget: 1000,
  maxTopK: 5,
  expansionLimit: 2,
});

console.log("\n===== CONTEXT OPTIMIZATION TEST =====");

console.log("Intent:", result.intent);
console.log("Dynamic Top-K:", result.dynamicTopK);
console.log("Original Candidates:", result.originalCandidates);
console.log("Primary Chunks:", result.primaryChunks);
console.log("Expanded Chunks:", result.expandedChunks);
console.log("Unique Chunks:", result.uniqueChunks);
console.log("Selected Chunks:", result.selectedChunks);
console.log("Total Tokens:", result.totalTokens);
console.log("Token Budget:", result.tokenBudget);
console.log("Remaining Tokens:", result.remainingTokens);

console.log("\n===== SELECTED CONTEXT =====");

result.chunks.forEach((chunk, index) => {
  console.log(`\nContext ${index + 1}`);
  console.log("Chunk ID:", chunk.chunkId);
  console.log("Chunk Index:", chunk.chunkIndex);
  console.log("Role:", chunk.sourceRole);
  console.log("Estimated Tokens:", chunk.estimatedTokens);
  console.log("Content:", chunk.content);
});
