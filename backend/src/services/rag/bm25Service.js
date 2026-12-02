const { tokenizeText } = require("./textChunker");

// Default BM25 parameters
const DEFAULT_K1 = 1.5;
const DEFAULT_B = 0.75;

/**
 * Calculate term frequency for a token list.
 */
const calculateTermFrequency = (tokens) => {
  const frequency = new Map();

  for (const token of tokens) {
    frequency.set(token, (frequency.get(token) || 0) + 1);
  }

  return frequency;
};

/**
 * Calculate document frequency for each query term.
 */
const calculateDocumentFrequency = (documents, queryTokens) => {
  const documentFrequency = new Map();

  for (const token of queryTokens) {
    documentFrequency.set(token, 0);
  }

  for (const document of documents) {
    const uniqueTokens = new Set(document.tokens);

    for (const token of queryTokens) {
      if (uniqueTokens.has(token)) {
        documentFrequency.set(token, documentFrequency.get(token) + 1);
      }
    }
  }

  return documentFrequency;
};

/**
 * Calculate BM25 Inverse Document Frequency.
 */
const calculateIDF = (totalDocuments, documentFrequency) => {
  return Math.log(
    1 + (totalDocuments - documentFrequency + 0.5) / (documentFrequency + 0.5),
  );
};

/**
 * Calculate BM25 score for one document.
 */
const calculateBM25Score = ({
  queryTokens,
  termFrequency,
  documentLength,
  averageDocumentLength,
  totalDocuments,
  documentFrequency,
  k1,
  b,
}) => {
  let score = 0;

  for (const token of queryTokens) {
    const tf = termFrequency.get(token) || 0;

    if (tf === 0) {
      continue;
    }

    const df = documentFrequency.get(token) || 0;

    const idf = calculateIDF(totalDocuments, df);

    const lengthNormalization =
      1 - b + b * (documentLength / (averageDocumentLength || 1));

    const numerator = tf * (k1 + 1);

    const denominator = tf + k1 * lengthNormalization;

    score += idf * (numerator / denominator);
  }

  return score;
};

/**
 * BM25 Search
 *
 * @param {string} query
 * @param {Array} documents
 * @param {Object} options
 *
 * Expected document:
 * {
 *   id: number,
 *   content: string
 * }
 */
const searchBM25 = (query, documents, options = {}) => {
  const { k1 = DEFAULT_K1, b = DEFAULT_B, limit = 20 } = options;

  if (typeof query !== "string" || !query.trim()) {
    return [];
  }

  if (!Array.isArray(documents) || documents.length === 0) {
    return [];
  }

  if (
    !Number.isFinite(k1) ||
    k1 <= 0 ||
    !Number.isFinite(b) ||
    b < 0 ||
    b > 1 ||
    !Number.isInteger(limit) ||
    limit <= 0
  ) {
    throw new Error("Invalid BM25 configuration.");
  }

  const queryTokens = [...new Set(tokenizeText(query))];

  if (queryTokens.length === 0) {
    return [];
  }

  // Tokenize every document.
  const preparedDocuments = documents.map((document) => {
    const tokens = tokenizeText(document.content || "");

    return {
      ...document,
      tokens,
      termFrequency: calculateTermFrequency(tokens),
      documentLength: tokens.length,
    };
  });

  const totalDocuments = preparedDocuments.length;

  // Calculate average document length.
  const totalLength = preparedDocuments.reduce(
    (sum, document) => sum + document.documentLength,
    0,
  );

  const averageDocumentLength = totalLength / totalDocuments || 1;

  // Calculate document frequency.
  const documentFrequency = calculateDocumentFrequency(
    preparedDocuments,
    queryTokens,
  );

  // Calculate BM25 scores.
  const results = preparedDocuments.map((document) => {
    const bm25Score = calculateBM25Score({
      queryTokens,
      termFrequency: document.termFrequency,
      documentLength: document.documentLength,
      averageDocumentLength,
      totalDocuments,
      documentFrequency,
      k1,
      b,
    });

    return {
      ...document,
      bm25Score,
    };
  });

  // Return only documents with matching query terms.
  return results
    .filter((document) => document.bm25Score > 0)
    .sort((a, b) => b.bm25Score - a.bm25Score)
    .slice(0, limit)
    .map(({ tokens, termFrequency, ...document }) => document);
};

module.exports = {
  searchBM25,
  calculateTermFrequency,
  calculateDocumentFrequency,
  calculateIDF,
  calculateBM25Score,
};
