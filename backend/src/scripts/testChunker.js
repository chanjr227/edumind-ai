const path = require("path");
const { extractPDFText } = require("../services/rag/pdfService");
const { splitTextIntoChunks } = require("../services/rag/textChunker");

async function testChunker() {
  try {
    const filePath = path.resolve("test-material.pdf");

    const pdf = await extractPDFText(filePath);

    const chunks = splitTextIntoChunks(pdf.text, 1000, 200);

    console.log("\n===== CHUNKING TEST =====");
    console.log("Total pages:", pdf.pageCount);
    console.log("Total characters:", pdf.text.length);
    console.log("Total chunks:", chunks.length);

    console.log("\n===== CHUNK PREVIEW =====");

    chunks.slice(0, 3).forEach((chunk) => {
      console.log(`\nChunk ${chunk.index + 1}`);
      console.log("Characters:", chunk.characterCount);
      console.log(chunk.content.substring(0, 300));
    });
  } catch (error) {
    console.error("Chunking test failed:", error.message);
    process.exitCode = 1;
  }
}

testChunker();
