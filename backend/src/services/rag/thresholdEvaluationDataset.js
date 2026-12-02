const thresholdEvaluationDataset = [
  // ========================================
  // IN-SCOPE: QUESTIONS WITHIN THE DOCUMENT
  // ========================================

  {
    id: 1,
    query: "Apa yang dimaksud dengan Internet of Things?",
    expectedInScope: true,
  },
  {
    id: 2,
    query: "Apa saja empat elemen inti yang membentuk sistem IoT?",
    expectedInScope: true,
  },
  {
    id: 3,
    query: "Apa perbedaan konektivitas jarak pendek dan jarak jauh dalam IoT?",
    expectedInScope: true,
  },
  {
    id: 4,
    query: "Apa perbedaan Edge Computing dan Cloud Computing dalam IoT?",
    expectedInScope: true,
  },
  {
    id: 5,
    query: "Apa fungsi antarmuka pengguna atau User Interface pada sistem IoT?",
    expectedInScope: true,
  },
  {
    id: 6,
    query: "Apa karakteristik utama perangkat Internet of Things?",
    expectedInScope: true,
  },
  {
    id: 7,
    query: "Apa perbedaan sensor analog dan sensor digital?",
    expectedInScope: true,
  },
  {
    id: 8,
    query: "Apa perbedaan sensor skalar dan sensor vektor?",
    expectedInScope: true,
  },
  {
    id: 9,
    query: "Bagaimana cara kerja sensor suhu dan kelembapan?",
    expectedInScope: true,
  },
  {
    id: 10,
    query: "Apa saja contoh sensor yang digunakan dalam aplikasi IoT?",
    expectedInScope: true,
  },
  {
    id: 11,
    query: "Apa yang dimaksud dengan sensitivitas sensor?",
    expectedInScope: true,
  },
  {
    id: 12,
    query:
      "Apa penyebab non-linearitas pada sensor dan bagaimana cara mengatasinya?",
    expectedInScope: true,
  },
  {
    id: 13,
    query: "Apa fungsi aktuator dalam ekosistem IoT?",
    expectedInScope: true,
  },
  {
    id: 14,
    query: "Apa saja jenis aktuator yang digunakan dalam IoT?",
    expectedInScope: true,
  },
  {
    id: 15,
    query:
      "Apa perbedaan Machine to Machine, Cyber-Physical System, dan Web of Things?",
    expectedInScope: true,
  },

  // ========================================
  // OUT-OF-SCOPE: QUESTIONS OUTSIDE DOCUMENT
  // ========================================

  {
    id: 16,
    query: "Siapa presiden pertama Amerika Serikat?",
    expectedInScope: false,
  },
  {
    id: 17,
    query: "Bagaimana cara membuat kue cokelat?",
    expectedInScope: false,
  },
  {
    id: 18,
    query: "Bagaimana cara kerja teknologi blockchain dalam cryptocurrency?",
    expectedInScope: false,
  },
  {
    id: 19,
    query: "Apa penyebab terjadinya gempa bumi?",
    expectedInScope: false,
  },
  {
    id: 20,
    query: "Bagaimana cara menghitung luas segitiga?",
    expectedInScope: false,
  },
  {
    id: 21,
    query: "Apa perbedaan bahasa pemrograman Java dan Python?",
    expectedInScope: false,
  },
  {
    id: 22,
    query: "Bagaimana proses fotosintesis pada tumbuhan?",
    expectedInScope: false,
  },
  {
    id: 23,
    query: "Apa saja strategi investasi saham untuk pemula?",
    expectedInScope: false,
  },
  {
    id: 24,
    query: "Bagaimana sejarah perkembangan Kerajaan Majapahit?",
    expectedInScope: false,
  },
  {
    id: 25,
    query: "Apa manfaat olahraga bagi kesehatan tubuh?",
    expectedInScope: false,
  },
];

module.exports = thresholdEvaluationDataset;
