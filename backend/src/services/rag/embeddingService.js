const getGeminiClient = require("../../config/gemini");

const EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";

async function generateEmbeddings(texts, taskType = "RETRIEVAL_DOCUMENT") {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const ai = await getGeminiClient();
  const embeddings = [];
  const batchSize = 10;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);

    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: batch,
      config: {
        taskType,
        outputDimensionality: 768,
      },
    });

    if (!response.embeddings || response.embeddings.length !== batch.length) {
      throw new Error("Gemini returned an incomplete embedding response.");
    }

    for (const item of response.embeddings) {
      if (!Array.isArray(item.values) || item.values.length === 0) {
        throw new Error("Invalid embedding vector returned by Gemini.");
      }

      embeddings.push(item.values);
    }

    console.log(`Generated embeddings: ${embeddings.length}/${texts.length}`);
  }

  return embeddings;
}

module.exports = { generateEmbeddings };
