const fs = require("fs");
const pdfParse = require("pdf-parse");

async function extractPDFText(filePath) {
  try {
    const buffer = fs.readFileSync(filePath);
    const data = await pdfParse(buffer);

    const extractedText = data.text.replace(/\s+/g, " ").trim();

    if (!extractedText) {
      throw new Error("PDF does not contain readable text.");
    }

    return {
      text: extractedText,
      pageCount: data.numpages,
      metadata: data.info,
    };
  } catch (error) {
    console.error("PDF Extraction Error:", error.message);
    throw error;
  }
}

module.exports = { extractPDFText };
