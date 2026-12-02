const fs = require("fs");
const pdfParse = require("pdf-parse");

// Normalize whitespace without aggressively modifying technical terms.
const normalizePageText = (text) => {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

async function extractPDFText(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      throw new Error("PDF file does not exist.");
    }

    const buffer = fs.readFileSync(filePath);

    const pages = [];

    const options = {
      pagerender: async (pageData) => {
        const textContent = await pageData.getTextContent();

        const items = textContent.items.filter(
          (item) => typeof item.str === "string" && item.str.trim().length > 0,
        );

        let pageText = "";
        let previousItem = null;

        for (const item of items) {
          const currentText = item.str;

          if (previousItem) {
            const previousY = previousItem.transform[5];
            const currentY = item.transform[5];

            const previousEndX = previousItem.transform[4] + previousItem.width;

            const currentStartX = item.transform[4];

            const verticalDifference = Math.abs(previousY - currentY);

            const horizontalGap = currentStartX - previousEndX;

            // New line when the PDF text moves to another row.
            if (verticalDifference > 3) {
              pageText += "\n";
            } else if (horizontalGap > 1) {
              // Preserve spacing between separate text items.
              pageText += " ";
            }
          }

          pageText += currentText;
          previousItem = item;
        }

        const normalizedPage = normalizePageText(pageText);

        pages.push(normalizedPage);

        return normalizedPage;
      },
    };

    const data = await pdfParse(buffer, options);

    const extractedText = normalizePageText(pages.join("\n"));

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

module.exports = {
  extractPDFText,
};
