function splitTextIntoChunks(text, chunkSize = 1000, overlap = 200) {
  if (typeof text !== "string" || !text.trim()) {
    return [];
  }

  if (chunkSize <= 0 || overlap < 0 || overlap >= chunkSize) {
    throw new Error("Invalid chunkSize or overlap configuration.");
  }

  const normalizedText = text.replace(/\s+/g, " ").trim();

  const chunks = [];
  let start = 0;

  while (start < normalizedText.length) {
    let end = Math.min(start + chunkSize, normalizedText.length);

    // Usahakan memotong pada batas spasi agar kata tidak terpotong.
    if (end < normalizedText.length) {
      const lastSpace = normalizedText.lastIndexOf(" ", end);

      if (lastSpace > start) {
        end = lastSpace;
      }
    }

    const chunk = normalizedText.substring(start, end).trim();

    if (chunk) {
      chunks.push({
        index: chunks.length,
        content: chunk,
        characterCount: chunk.length,
      });
    }

    if (end >= normalizedText.length) {
      break;
    }

    start = end - overlap;
  }

  return chunks;
}

module.exports = { splitTextIntoChunks };
