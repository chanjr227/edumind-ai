const path = require("path");
const dotenv = require("dotenv");

dotenv.config();

const { extractPDFText } = require("../services/rag/pdfService");
const { splitTextIntoChunks } = require("../services/rag/textChunker");
const { generateEmbeddings } = require("../services/rag/embeddingService");

async function testEmbeddings() {
  try {
    console.log("Reading PDF...");

    const filePath = path.resolve("test-material.pdf");
    const pdf = await extractPDFText(filePath);

    console.log("Splitting document into chunks...");

    const chunks = splitTextIntoChunks(pdf.text, 1000, 200);

    console.log("Total chunks:", chunks.length);
    console.log("\nGenerating Gemini embeddings...\n");

    const embeddings = await generateEmbeddings(
      chunks.map((chunk) => chunk.content),
    );

    console.log("\n===== EMBEDDING TEST SUCCESS =====");
    console.log("Total chunks:", chunks.length);
    console.log("Total embeddings:", embeddings.length);
    console.log("Vector dimensions:", embeddings[0].length);
    console.log("\nFirst embedding preview:");
    console.log(embeddings[0].slice(0, 10));
  } catch (error) {
    console.error("\nEmbedding test failed:", error.message);
    process.exitCode = 1;
  }
}

testEmbeddings();
