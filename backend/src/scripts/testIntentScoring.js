const { calculateIntentScore } = require("../services/rag/rerankingService");

const testCases = [
  {
    intent: "DEFINITION",
    content:
      "DEFINISI INTERNET OF THINGS (IOT). IoT adalah konsep dimana berbagai perangkat saling berkomunikasi.",
    expected: "HIGH",
  },
  {
    intent: "DEFINITION",
    content:
      "Aplikasi dari IoT yang menggunakan web untuk menghubungkan perangkat fisik.",
    expected: "LOW",
  },
  {
    intent: "COMPONENTS",
    content:
      "Sistem IoT terdiri dari sensor, konektivitas, pemrosesan data, dan antarmuka pengguna.",
    expected: "HIGH",
  },
  {
    intent: "FUNCTION",
    content:
      "Aktuator berfungsi menerima perintah dan melakukan tindakan fisik.",
    expected: "HIGH",
  },
  {
    intent: "EXAMPLES",
    content:
      "Contoh penerapan IoT dalam kehidupan sehari-hari adalah smart home.",
    expected: "HIGH",
  },
  {
    intent: "BENEFITS",
    content: "IoT memberikan manfaat berupa efisiensi dan otomatisasi.",
    expected: "HIGH",
  },
  {
    intent: "EXPLANATION",
    content:
      "Setelah data dikumpulkan sensor, data dikirim dan kemudian diproses.",
    expected: "HIGH",
  },
  {
    intent: "COMPARISON",
    content:
      "Konektivitas jarak pendek menggunakan Bluetooth, sedangkan jarak jauh menggunakan LPWAN.",
    expected: "HIGH",
  },

  {
    intent: "EXPLANATION",
    content:
      "SistemIoTbekerjamelaluiempatelemenintiyangsalingterhubungsetelahdatadikumpulkan",
    expected: "HIGH",
  },
];

console.log("========================================");
console.log("EDUMIND AI - INTENT SCORING TEST");
console.log("========================================");

let passed = 0;

for (const test of testCases) {
  const score = calculateIntentScore(test.content, test.intent);

  const actual = score >= 0.5 ? "HIGH" : score > 0 ? "MEDIUM" : "LOW";

  const success = actual === test.expected;

  if (success) passed++;

  console.log(
    `${success ? "PASS" : "FAIL"} | ${test.intent} | ` +
      `Score: ${score} | Expected: ${test.expected} | Actual: ${actual}`,
  );
}

console.log("----------------------------------------");
console.log(`Result: ${passed}/${testCases.length} passed`);
console.log("----------------------------------------");

process.exitCode = passed === testCases.length ? 0 : 1;
