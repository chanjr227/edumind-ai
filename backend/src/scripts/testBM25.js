const { searchBM25 } = require("../services/rag/bm25Service");

const documents = [
  {
    id: 1,
    content:
      "Internet of Things adalah konsep perangkat yang saling terhubung melalui internet untuk bertukar data.",
  },
  {
    id: 2,
    content:
      "Sensor dan aktuator merupakan komponen utama dalam sistem Internet of Things.",
  },
  {
    id: 3,
    content:
      "Smart home menggunakan teknologi IoT untuk mengontrol lampu, suhu ruangan, dan perangkat elektronik.",
  },
  {
    id: 4,
    content:
      "Teknologi Bluetooth dan WiFi digunakan sebagai media komunikasi antar perangkat IoT.",
  },
  {
    id: 5,
    content:
      "Machine learning digunakan untuk menganalisis data dan membuat prediksi.",
  },
];

const queries = [
  "Apa itu Internet of Things?",
  "Sebutkan komponen utama IoT",
  "Contoh penerapan IoT dalam kehidupan sehari-hari",
  "Bagaimana perangkat IoT saling berkomunikasi?",
];

for (const query of queries) {
  console.log("\n========================================");
  console.log("QUERY:", query);
  console.log("========================================");

  const results = searchBM25(query, documents, {
    k1: 1.5,
    b: 0.75,
    limit: 5,
  });

  if (results.length === 0) {
    console.log("No relevant documents found.");
    continue;
  }

  results.forEach((result, index) => {
    console.log(`\nRank: ${index + 1}`);
    console.log("Document ID:", result.id);
    console.log("BM25 Score:", result.bm25Score.toFixed(6));
    console.log("Content:", result.content);
  });
}
