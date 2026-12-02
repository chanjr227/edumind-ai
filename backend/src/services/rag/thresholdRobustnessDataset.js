const thresholdRobustnessDataset = [
  // ========================================
  // A. IN-SCOPE PARAPHRASED QUESTIONS (15)
  // Pertanyaan relevan dengan materi,
  // tetapi menggunakan formulasi berbeda.
  // ========================================

  {
    id: 1,
    query:
      "Bisakah dijelaskan konsep dasar Internet of Things dan bagaimana perangkat saling terhubung?",
    expectedInScope: true,
  },
  {
    id: 2,
    query:
      "Apa saja bagian utama yang memungkinkan sebuah ekosistem IoT bekerja?",
    expectedInScope: true,
  },
  {
    id: 3,
    query: "Mengapa perangkat IoT membutuhkan konektivitas jaringan?",
    expectedInScope: true,
  },
  {
    id: 4,
    query:
      "Bagaimana perbandingan pemrosesan data secara lokal dengan pemrosesan melalui cloud?",
    expectedInScope: true,
  },
  {
    id: 5,
    query:
      "Bagaimana pengguna berinteraksi dan memantau perangkat melalui platform IoT?",
    expectedInScope: true,
  },
  {
    id: 6,
    query:
      "Apa kemampuan yang membuat perangkat dapat dikategorikan sebagai perangkat IoT?",
    expectedInScope: true,
  },
  {
    id: 7,
    query:
      "Bagaimana membedakan sensor yang menghasilkan sinyal analog dengan sinyal digital?",
    expectedInScope: true,
  },
  {
    id: 8,
    query:
      "Bagaimana perbedaan sensor yang mengukur satu besaran dan sensor yang mengukur beberapa komponen vektor?",
    expectedInScope: true,
  },
  {
    id: 9,
    query:
      "Bagaimana sensor mendeteksi perubahan kondisi lingkungan seperti temperatur dan kelembapan?",
    expectedInScope: true,
  },
  {
    id: 10,
    query:
      "Sebutkan perangkat sensor yang dapat digunakan untuk mendeteksi kondisi fisik lingkungan.",
    expectedInScope: true,
  },
  {
    id: 11,
    query: "Apa makna sensitivitas dalam pengukuran menggunakan sensor?",
    expectedInScope: true,
  },
  {
    id: 12,
    query:
      "Mengapa hubungan antara masukan dan keluaran sebuah sensor terkadang tidak berbentuk garis lurus?",
    expectedInScope: true,
  },
  {
    id: 13,
    query:
      "Bagaimana perangkat aktuator mengubah perintah sistem menjadi tindakan fisik?",
    expectedInScope: true,
  },
  {
    id: 14,
    query: "Apa kategori atau bentuk aktuator yang dibahas dalam materi IoT?",
    expectedInScope: true,
  },
  {
    id: 15,
    query:
      "Apa perbedaan konsep komunikasi antar mesin, sistem siber-fisik, dan penggunaan web untuk perangkat?",
    expectedInScope: true,
  },

  // ========================================
  // B. GENERAL OUT-OF-SCOPE QUESTIONS (10)
  // Tidak berkaitan dengan materi dokumen.
  // ========================================

  {
    id: 16,
    query: "Bagaimana cara menyusun laporan keuangan perusahaan?",
    expectedInScope: false,
  },
  {
    id: 17,
    query: "Apa faktor yang memengaruhi pertumbuhan ekonomi suatu negara?",
    expectedInScope: false,
  },
  {
    id: 18,
    query: "Bagaimana proses pembentukan tata surya?",
    expectedInScope: false,
  },
  {
    id: 19,
    query: "Apa perbedaan sistem pencernaan manusia dan hewan ruminansia?",
    expectedInScope: false,
  },
  {
    id: 20,
    query: "Bagaimana cara menentukan median dan modus dalam statistika?",
    expectedInScope: false,
  },
  {
    id: 21,
    query: "Apa penyebab terjadinya Perang Dunia Kedua?",
    expectedInScope: false,
  },
  {
    id: 22,
    query: "Bagaimana cara membuat desain antarmuka aplikasi perbankan?",
    expectedInScope: false,
  },
  {
    id: 23,
    query: "Apa saja teknik dasar dalam fotografi digital?",
    expectedInScope: false,
  },
  {
    id: 24,
    query: "Bagaimana mekanisme kerja sistem kekebalan tubuh manusia?",
    expectedInScope: false,
  },
  {
    id: 25,
    query: "Apa perbedaan hukum pidana dan hukum perdata?",
    expectedInScope: false,
  },

  // ========================================
  // C. HARD NEGATIVE QUESTIONS (10)
  // Masih berhubungan dengan IoT atau teknologi,
  // tetapi detail yang ditanyakan tidak tersedia
  // dalam dokumen pembelajaran yang diuji.
  // ========================================

  {
    id: 26,
    query:
      "Bagaimana konfigurasi MQTT QoS level 2 untuk menjamin pengiriman pesan?",
    expectedInScope: false,
  },
  {
    id: 27,
    query:
      "Bagaimana cara menghubungkan ESP32 dengan MQTT broker menggunakan Arduino IDE?",
    expectedInScope: false,
  },
  {
    id: 28,
    query:
      "Bagaimana implementasi enkripsi TLS untuk mengamankan komunikasi perangkat IoT?",
    expectedInScope: false,
  },
  {
    id: 29,
    query:
      "Bagaimana cara menulis program Arduino untuk membaca sensor ultrasonik HC-SR04?",
    expectedInScope: false,
  },
  {
    id: 30,
    query:
      "Bagaimana membangun REST API menggunakan Node.js untuk menerima data sensor IoT?",
    expectedInScope: false,
  },
  {
    id: 31,
    query:
      "Bagaimana cara melakukan deployment aplikasi IoT menggunakan Docker dan Kubernetes?",
    expectedInScope: false,
  },
  {
    id: 32,
    query:
      "Bagaimana menghitung konsumsi daya dan kapasitas baterai untuk node sensor IoT?",
    expectedInScope: false,
  },
  {
    id: 33,
    query:
      "Bagaimana melakukan training model machine learning untuk mendeteksi anomali data sensor?",
    expectedInScope: false,
  },
  {
    id: 34,
    query: "Bagaimana membuat firmware OTA update untuk perangkat ESP32?",
    expectedInScope: false,
  },
  {
    id: 35,
    query:
      "Bagaimana implementasi protokol CoAP pada perangkat IoT menggunakan bahasa C?",
    expectedInScope: false,
  },
];

module.exports = thresholdRobustnessDataset;
