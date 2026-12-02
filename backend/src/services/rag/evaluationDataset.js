const evaluationDataset = [
  {
    id: 1,
    query: "Apa yang dimaksud dengan Internet of Things?",
    intent: "DEFINITION",
    relevantChunkIds: [1, 2],
  },
  {
    id: 2,
    query: "Apa saja empat elemen inti yang membentuk sistem IoT?",
    intent: "COMPONENTS",
    relevantChunkIds: [1, 2, 3, 4],
  },
  {
    id: 3,
    query: "Apa perbedaan konektivitas jarak pendek dan jarak jauh dalam IoT?",
    intent: "COMPARISON",
    relevantChunkIds: [2, 3],
  },
  {
    id: 4,
    query: "Apa perbedaan Edge Computing dan Cloud Computing dalam IoT?",
    intent: "COMPARISON",
    relevantChunkIds: [3, 4],
  },
  {
    id: 5,
    query: "Apa fungsi antarmuka pengguna atau User Interface pada sistem IoT?",
    intent: "FUNCTION",
    relevantChunkIds: [4],
  },
  {
    id: 6,
    query: "Apa karakteristik utama perangkat Internet of Things?",
    intent: "COMPONENTS",
    relevantChunkIds: [5, 6],
  },
  {
    id: 7,
    query: "Apa perbedaan sensor analog dan sensor digital?",
    intent: "COMPARISON",
    relevantChunkIds: [7, 8],
  },
  {
    id: 8,
    query: "Apa perbedaan sensor skalar dan sensor vektor?",
    intent: "COMPARISON",
    relevantChunkIds: [8, 9, 10],
  },
  {
    id: 9,
    query: "Bagaimana cara kerja sensor suhu dan kelembapan?",
    intent: "EXPLANATION",
    relevantChunkIds: [10, 11],
  },
  {
    id: 10,
    query: "Apa saja contoh sensor yang digunakan dalam aplikasi IoT?",
    intent: "EXAMPLES",
    relevantChunkIds: [7, 10, 11, 12, 13, 14],
  },
  {
    id: 11,
    query: "Apa yang dimaksud dengan sensitivitas sensor?",
    intent: "DEFINITION",
    relevantChunkIds: [15, 16],
  },
  {
    id: 12,
    query:
      "Apa penyebab non-linearitas pada sensor dan bagaimana cara mengatasinya?",
    intent: "EXPLANATION",
    relevantChunkIds: [16, 17, 18, 19, 20, 21],
  },
  {
    id: 13,
    query: "Apa fungsi aktuator dalam ekosistem IoT?",
    intent: "FUNCTION",
    relevantChunkIds: [2, 22],
  },
  {
    id: 14,
    query: "Apa saja jenis aktuator yang digunakan dalam IoT?",
    intent: "COMPONENTS",
    relevantChunkIds: [22, 23, 24, 25, 26, 27],
  },
  {
    id: 15,
    query:
      "Apa perbedaan Machine to Machine, Cyber-Physical System, dan Web of Things?",
    intent: "COMPARISON",
    relevantChunkIds: [31, 32],
  },
];

module.exports = evaluationDataset;
