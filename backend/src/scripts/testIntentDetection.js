const testCases = [
  {
    query: "Apa yang dimaksud dengan Internet of Things?",
    expected: "DEFINITION",
  },
  {
    query: "Apa saja empat elemen inti yang membentuk sistem IoT?",
    expected: "COMPONENTS",
  },
  {
    query: "Apa contoh penerapan IoT dalam kehidupan sehari-hari?",
    expected: "EXAMPLES",
  },
  {
    query: "Apa perbedaan sensor analog dan sensor digital?",
    expected: "COMPARISON",
  },
  {
    query: "Apa fungsi aktuator dalam ekosistem IoT?",
    expected: "FUNCTION",
  },
  {
    query: "Apa manfaat penggunaan Internet of Things?",
    expected: "BENEFITS",
  },
  {
    query: "Bagaimana cara kerja sensor suhu?",
    expected: "EXPLANATION",
  },
  {
    query: "Jelaskan perkembangan teknologi IoT.",
    expected: "GENERAL",
  },
];

// Salin fungsi detectSearchIntent dari aiController.js
// ke bagian atas file ini untuk pengujian mandiri.

const detectSearchIntent = (query) => {
  const normalizedQuery = query.toLowerCase().replace(/\s+/g, " ").trim();

  if (
    /\b(perbedaan|beda antara|bandingkan|dibandingkan|perbandingan|persamaan dan perbedaan|lebih baik|mana yang lebih)\b/i.test(
      normalizedQuery,
    )
  )
    return "COMPARISON";

  if (
    /\b(apa itu|apa yang dimaksud|pengertian|definisi|arti dari|maksud dari|jelaskan arti|what is)\b/i.test(
      normalizedQuery,
    )
  )
    return "DEFINITION";

  if (
    /\b(fungsi|kegunaan|peran|digunakan untuk|bertugas untuk|berfungsi sebagai)\b/i.test(
      normalizedQuery,
    )
  )
    return "FUNCTION";

  if (
    /\b(contoh|penerapan|implementasi|dalam kehidupan|misalnya|aplikasi|studi kasus)\b/i.test(
      normalizedQuery,
    )
  )
    return "EXAMPLES";

  if (
    /\b(komponen|bagian|elemen|unsur|struktur|terdiri dari|jenis jenis|jenis-jenis)\b/i.test(
      normalizedQuery,
    )
  )
    return "COMPONENTS";

  if (
    /\b(manfaat|keuntungan|kelebihan|benefit|advantages|dampak positif)\b/i.test(
      normalizedQuery,
    )
  )
    return "BENEFITS";

  if (
    /\b(bagaimana|mengapa|kenapa|cara kerja|proses kerja|penyebab|alasan|jelaskan proses)\b/i.test(
      normalizedQuery,
    )
  )
    return "EXPLANATION";

  return "GENERAL";
};

let passed = 0;

console.log("================================");
console.log("EDUMIND AI - INTENT TEST");
console.log("================================");

for (const test of testCases) {
  const actual = detectSearchIntent(test.query);
  const success = actual === test.expected;

  if (success) passed++;

  console.log(`${success ? "PASS" : "FAIL"} | ${test.query}`);
  console.log(`Expected: ${test.expected} | Actual: ${actual}`);
}

console.log("--------------------------------");
console.log(`Result: ${passed}/${testCases.length} passed`);
console.log("--------------------------------");
