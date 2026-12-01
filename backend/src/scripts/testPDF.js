const path = require("path");
const { extractPDFText } = require("../services/rag/pdfService");

async function testPDF() {
  try {
    const filePath = process.argv[2];

    if (!filePath) {
      console.log("Usage: node src/scripts/testPDF.js <path-to-pdf>");
      process.exitCode = 1;
      return;
    }

    const absolutePath = path.resolve(filePath);
    const result = await extractPDFText(absolutePath);

    console.log("\nPDF extraction successful!");
    console.log("Pages:", result.pageCount);
    console.log("Text length:", result.text.length);
    console.log("\nExtracted text preview:\n");
    console.log(result.text.substring(0, 1000));
  } catch (error) {
    console.error("PDF test failed:", error.message);
    process.exitCode = 1;
  }
}

testPDF();
