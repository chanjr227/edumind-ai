const answerEvaluationDataset = [
  {
    id: 1,
    question: "Apa yang dimaksud dengan Internet of Things?",
    intent: "DEFINITION",
    expectedKeyPoints: [
      "Menjelaskan pengertian Internet of Things.",
      "Menjelaskan bahwa IoT menghubungkan perangkat atau objek fisik melalui jaringan.",
      "Menjelaskan kemampuan perangkat untuk mengumpulkan dan bertukar data.",
    ],
  },
  {
    id: 2,
    question: "Apa saja empat elemen inti yang membentuk sistem IoT?",
    intent: "COMPONENTS",
    expectedKeyPoints: [
      "Menyebutkan empat elemen inti sistem IoT sesuai dokumen.",
      "Menjelaskan fungsi setiap elemen.",
      "Menjelaskan hubungan atau alur kerja antar elemen.",
    ],
  },
  {
    id: 3,
    question:
      "Apa perbedaan konektivitas jarak pendek dan jarak jauh dalam IoT?",
    intent: "COMPARISON",
    expectedKeyPoints: [
      "Menjelaskan perbedaan jangkauan komunikasi.",
      "Menjelaskan karakteristik konektivitas jarak pendek.",
      "Menjelaskan karakteristik konektivitas jarak jauh.",
      "Memberikan contoh teknologi yang disebutkan dalam dokumen.",
    ],
  },
  {
    id: 4,
    question: "Apa perbedaan Edge Computing dan Cloud Computing dalam IoT?",
    intent: "COMPARISON",
    expectedKeyPoints: [
      "Menjelaskan lokasi pemrosesan data pada Edge Computing.",
      "Menjelaskan lokasi pemrosesan data pada Cloud Computing.",
      "Membandingkan latensi atau kecepatan respons.",
      "Menjelaskan perbedaan kebutuhan konektivitas atau pengiriman data.",
    ],
  },
  {
    id: 5,
    question:
      "Apa fungsi antarmuka pengguna atau User Interface pada sistem IoT?",
    intent: "FUNCTION",
    expectedKeyPoints: [
      "Menjelaskan fungsi antarmuka pengguna dalam sistem IoT.",
      "Menjelaskan bagaimana pengguna memantau informasi atau data perangkat.",
      "Menjelaskan bagaimana pengguna berinteraksi atau mengendalikan sistem.",
    ],
  },
  {
    id: 6,
    question: "Apa karakteristik utama perangkat Internet of Things?",
    intent: "COMPONENTS",
    expectedKeyPoints: [
      "Menjelaskan karakteristik utama perangkat IoT berdasarkan dokumen.",
      "Mencakup kemampuan identifikasi perangkat jika dijelaskan dalam dokumen.",
      "Mencakup kemampuan komunikasi atau pertukaran informasi.",
      "Mencakup karakteristik konfigurasi atau integrasi sistem jika tersedia.",
    ],
  },
  {
    id: 7,
    question: "Apa perbedaan sensor analog dan sensor digital?",
    intent: "COMPARISON",
    expectedKeyPoints: [
      "Menjelaskan karakteristik sinyal analog.",
      "Menjelaskan karakteristik sinyal digital.",
      "Membandingkan bentuk keluaran kedua jenis sensor.",
    ],
  },
  {
    id: 8,
    question: "Apa perbedaan sensor skalar dan sensor vektor?",
    intent: "COMPARISON",
    expectedKeyPoints: [
      "Menjelaskan pengertian sensor skalar.",
      "Menjelaskan pengertian sensor vektor.",
      "Membandingkan pengukuran besaran tanpa arah dan besaran yang memiliki arah.",
      "Memberikan contoh jika tersedia dalam dokumen.",
    ],
  },
  {
    id: 9,
    question: "Bagaimana cara kerja sensor suhu dan kelembapan?",
    intent: "EXPLANATION",
    expectedKeyPoints: [
      "Menjelaskan besaran fisik yang dideteksi sensor suhu.",
      "Menjelaskan besaran fisik yang dideteksi sensor kelembapan.",
      "Menjelaskan proses perubahan hasil pengukuran menjadi sinyal atau data.",
      "Menjelaskan bagaimana data digunakan atau dikirim dalam sistem.",
    ],
  },
  {
    id: 10,
    question: "Apa saja contoh sensor yang digunakan dalam aplikasi IoT?",
    intent: "EXAMPLES",
    expectedKeyPoints: [
      "Menyebutkan beberapa contoh sensor yang terdapat dalam dokumen.",
      "Menjelaskan fungsi atau besaran yang dideteksi sensor.",
      "Menghubungkan contoh sensor dengan penggunaannya dalam aplikasi IoT.",
    ],
  },
  {
    id: 11,
    question: "Apa yang dimaksud dengan sensitivitas sensor?",
    intent: "DEFINITION",
    expectedKeyPoints: [
      "Menjelaskan definisi sensitivitas sensor.",
      "Menjelaskan hubungan perubahan masukan dengan perubahan keluaran sensor.",
      "Menjelaskan makna sensitivitas terhadap kemampuan sensor mendeteksi perubahan.",
    ],
  },
  {
    id: 12,
    question:
      "Apa penyebab non-linearitas pada sensor dan bagaimana cara mengatasinya?",
    intent: "EXPLANATION",
    expectedKeyPoints: [
      "Menjelaskan pengertian non-linearitas sensor.",
      "Mengidentifikasi penyebab non-linearitas berdasarkan dokumen.",
      "Menjelaskan metode atau pendekatan untuk mengatasinya.",
      "Menjelaskan tujuan perbaikan linearitas hasil pengukuran.",
    ],
  },
  {
    id: 13,
    question: "Apa fungsi aktuator dalam ekosistem IoT?",
    intent: "FUNCTION",
    expectedKeyPoints: [
      "Menjelaskan fungsi aktuator dalam sistem IoT.",
      "Menjelaskan bahwa aktuator menerima perintah atau sinyal kendali.",
      "Menjelaskan perubahan sinyal menjadi tindakan atau aksi fisik.",
    ],
  },
  {
    id: 14,
    question: "Apa saja jenis aktuator yang digunakan dalam IoT?",
    intent: "COMPONENTS",
    expectedKeyPoints: [
      "Menyebutkan jenis aktuator yang dijelaskan dalam dokumen.",
      "Menjelaskan prinsip kerja setiap jenis aktuator yang tersedia.",
      "Menyebutkan karakteristik atau contoh penggunaan jika tersedia.",
      "Tidak mengarang penjelasan untuk jenis aktuator yang tidak dibahas.",
    ],
  },
  {
    id: 15,
    question:
      "Apa perbedaan Machine to Machine, Cyber-Physical System, dan Web of Things?",
    intent: "COMPARISON",
    expectedKeyPoints: [
      "Menjelaskan pengertian Machine to Machine (M2M).",
      "Menjelaskan pengertian Cyber-Physical System (CPS).",
      "Menjelaskan pengertian Web of Things (WoT).",
      "Membandingkan karakteristik dan fokus ketiga konsep tersebut.",
    ],
  },
];

module.exports = answerEvaluationDataset;
