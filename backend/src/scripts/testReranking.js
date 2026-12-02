const { rerankCandidates } = require("../services/rag/rerankingService");

const candidates = [
  {
    chunkId: 1,
    chunkIndex: 0,
    content:
      "Internet of Things adalah konsep perangkat fisik yang terhubung dan saling bertukar data melalui internet.",
    semanticScore: 0.727,
  },
  {
    chunkId: 30,
    chunkIndex: 29,
    content:
      "Perkembangan Internet of Things dimulai dari penggunaan RFID dan berkembang menjadi berbagai aplikasi teknologi.",
    semanticScore: 0.7395,
  },
  {
    chunkId: 32,
    chunkIndex: 31,
    content:
      "Web of Things merupakan konsep integrasi perangkat IoT dengan teknologi web.",
    semanticScore: 0.7193,
  },
  {
    chunkId: 2,
    chunkIndex: 1,
    content:
      "Sensor mengumpulkan data dan aktuator menerima perintah untuk melakukan tindakan fisik.",
    semanticScore: 0.7264,
  },
];

const query = "Apa yang dimaksud dengan Internet of Things?";
const intent = "DEFINITION";

const results = rerankCandidates(candidates, query, intent);

console.log("========================================");
console.log("EDUMIND AI - RERANKING TEST");
console.log("========================================");

console.log("Query:", query);
console.log("Intent:", intent);

console.table(
  results.map((item) => ({
    chunkId: item.chunkId,
    semanticScore: item.semanticScore,
    keywordScore: item.keywordScore,
    intentScore: item.intentScore,
    rerankScore: item.rerankScore,
    rank: item.relevanceRank,
  })),
);

console.log("========================================");
console.log("FINAL RANKING");
console.log("========================================");

results.forEach((item) => {
  console.log(
    `Rank ${item.relevanceRank}: Chunk ${item.chunkId} | Score: ${item.rerankScore}`,
  );
});
