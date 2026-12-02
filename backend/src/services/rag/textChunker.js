const STOPWORDS = new Set([
  "apa",
  "itu",
  "yang",
  "dan",
  "atau",
  "di",
  "ke",
  "dari",
  "untuk",
  "dengan",
  "pada",
  "adalah",
  "merupakan",
  "bagaimana",
  "mengapa",
  "jelaskan",
  "sebutkan",
  "tentang",
  "dalam",
  "secara",
  "sebuah",
  "suatu",
  "the",
  "is",
  "of",
  "a",
  "an",
  "and",
  "to",
]);

// Normalize extracted PDF text.
const normalizeExtractedText = (text) => {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

// Tokenize text for BM25 metadata.
const tokenizeText = (text) => {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word));
};

// Find a suitable boundary near the target position.
const findChunkBoundary = (text, start, targetEnd) => {
  if (targetEnd >= text.length) {
    return text.length;
  }

  // Prefer sentence endings.
  const sentencePattern = /[.!?](?=\s|$)/g;

  let sentenceBoundary = -1;
  let match;

  while ((match = sentencePattern.exec(text)) !== null) {
    if (
      match.index > start &&
      match.index <= targetEnd &&
      match.index >= targetEnd - 200
    ) {
      sentenceBoundary = match.index + 1;
    }
  }

  if (sentenceBoundary > start) {
    return sentenceBoundary;
  }

  // Fall back to word boundary.
  const lastSpace = text.lastIndexOf(" ", targetEnd);

  if (lastSpace > start) {
    return lastSpace;
  }

  return targetEnd;
};

function splitTextIntoChunks(text, chunkSize = 1000, overlap = 200) {
  if (typeof text !== "string" || !text.trim()) {
    return [];
  }

  if (
    !Number.isInteger(chunkSize) ||
    !Number.isInteger(overlap) ||
    chunkSize <= 0 ||
    overlap < 0 ||
    overlap >= chunkSize
  ) {
    throw new Error("Invalid chunkSize or overlap configuration.");
  }

  const normalizedText = normalizeExtractedText(text);

  const chunks = [];
  let start = 0;

  while (start < normalizedText.length) {
    const targetEnd = Math.min(start + chunkSize, normalizedText.length);

    const end = findChunkBoundary(normalizedText, start, targetEnd);

    const content = normalizedText.substring(start, end).trim();

    if (content) {
      const tokens = tokenizeText(content);

      chunks.push({
        index: chunks.length,
        content,
        characterCount: content.length,
        tokenCount: tokens.length,
        tokens,
      });
    }

    if (end >= normalizedText.length) {
      break;
    }

    // Move forward while preserving overlap.
    let nextStart = Math.max(0, end - overlap);

    // Prevent an infinite loop.
    if (nextStart <= start) {
      nextStart = end;
    }

    start = nextStart;
  }

  return chunks;
}

module.exports = {
  splitTextIntoChunks,
  normalizeExtractedText,
  tokenizeText,
};
