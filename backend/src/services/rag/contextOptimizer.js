const DEFAULT_TOKEN_BUDGET = 3000;
const DEFAULT_MAX_TOP_K = 5;
const DEFAULT_EXPANSION_LIMIT = 2;

// ========================================
// TOKEN ESTIMATION
// ========================================

const estimateTokens = (text) => {
  if (typeof text !== "string" || !text.trim()) {
    return 0;
  }

  return Math.ceil(text.length / 4);
};

// ========================================
// DYNAMIC TOP-K
// ========================================

const TOP_K_BY_INTENT = {
  DEFINITION: 3,
  COMPONENTS: 5,
  EXAMPLES: 5,
  BENEFITS: 4,
  FUNCTION: 4,
  COMPARISON: 5,
  EXPLANATION: 5,
  GENERAL: 4,
};

const getDynamicTopK = (intent) => {
  return TOP_K_BY_INTENT[intent] ?? TOP_K_BY_INTENT.GENERAL;
};

// ========================================
// CHUNK NORMALIZATION
// ========================================

const normalizeChunk = (chunk) => {
  if (!chunk || typeof chunk !== "object") {
    throw new Error("Invalid chunk provided.");
  }

  const chunkId = chunk.id ?? chunk.chunkId;
  const documentId = chunk.documentId ?? chunk.document?.id;

  if (!Number.isSafeInteger(Number(chunkId)) || Number(chunkId) <= 0) {
    throw new Error("Chunk must have a valid ID.");
  }

  if (!Number.isSafeInteger(Number(documentId)) || Number(documentId) <= 0) {
    throw new Error("Chunk must have a valid document ID.");
  }

  if (
    !Number.isSafeInteger(Number(chunk.chunkIndex)) ||
    Number(chunk.chunkIndex) < 0
  ) {
    throw new Error("Chunk must have a valid chunkIndex.");
  }

  if (typeof chunk.content !== "string") {
    throw new Error("Chunk content must be a string.");
  }

  return {
    ...chunk,
    id: Number(chunkId),
    chunkId: Number(chunkId),
    documentId: Number(documentId),
    chunkIndex: Number(chunk.chunkIndex),
  };
};

const getChunkKey = (chunk) => `${chunk.documentId}:${chunk.chunkIndex}`;

// ========================================
// CONTENT DEDUPLICATION
// ========================================

const normalizeContent = (content) => {
  if (typeof content !== "string") {
    return "";
  }

  return content
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const removeDuplicateChunks = (chunks) => {
  const seenIds = new Set();
  const seenContent = new Set();

  const prioritized = [...chunks].sort((a, b) => {
    if (a.sourceRole !== b.sourceRole) {
      return a.sourceRole === "PRIMARY" ? -1 : 1;
    }

    return (a.relevanceRank ?? Infinity) - (b.relevanceRank ?? Infinity);
  });

  return prioritized.filter((chunk) => {
    const key = getChunkKey(chunk);
    const normalized = normalizeContent(chunk.content);

    if (seenIds.has(key) || !normalized || seenContent.has(normalized)) {
      return false;
    }

    seenIds.add(key);
    seenContent.add(normalized);

    return true;
  });
};

// ========================================
// ADJACENT CHUNK EXPANSION
// ========================================

const expandAdjacentChunks = (rankedChunks, allChunks, options = {}) => {
  const { expansionLimit = DEFAULT_EXPANSION_LIMIT } = options;

  if (!Number.isInteger(expansionLimit) || expansionLimit < 0) {
    throw new Error("Invalid expansionLimit.");
  }

  const chunkMap = new Map();

  for (const rawChunk of allChunks) {
    const chunk = normalizeChunk(rawChunk);
    const key = getChunkKey(chunk);

    if (chunkMap.has(key)) {
      throw new Error(`Duplicate chunk position detected: ${key}`);
    }

    chunkMap.set(key, chunk);
  }

  const normalizedRankedChunks = rankedChunks.map(normalizeChunk);

  // Register all primary positions first.
  // This prevents an adjacent chunk from replacing a PRIMARY chunk.
  const primaryKeys = new Set(normalizedRankedChunks.map(getChunkKey));

  const includedKeys = new Set();
  const expanded = [];

  // ========================================
  // STEP 1: ADD ALL PRIMARY CHUNKS
  // ========================================

  normalizedRankedChunks.forEach((chunk, rankIndex) => {
    const key = getChunkKey(chunk);

    if (includedKeys.has(key)) {
      return;
    }

    includedKeys.add(key);

    const primaryScore =
      chunk.rerankScore ?? chunk.semanticScore ?? chunk.score ?? 0;

    expanded.push({
      ...chunk,
      sourceRole: "PRIMARY",
      relevanceRank: rankIndex + 1,
      parentChunkId: null,
      score: primaryScore,
    });
  });

  // ========================================
  // STEP 2: ADD ADJACENT CHUNKS
  // ========================================

  normalizedRankedChunks.forEach((chunk, rankIndex) => {
    if (rankIndex >= expansionLimit) {
      return;
    }

    const primaryScore =
      chunk.rerankScore ?? chunk.semanticScore ?? chunk.score ?? 0;

    const adjacentIndexes = [chunk.chunkIndex - 1, chunk.chunkIndex + 1];

    for (const adjacentIndex of adjacentIndexes) {
      if (adjacentIndex < 0) {
        continue;
      }

      const adjacentKey = `${chunk.documentId}:${adjacentIndex}`;

      // Never downgrade a PRIMARY chunk to ADJACENT.
      if (primaryKeys.has(adjacentKey)) {
        continue;
      }

      // Avoid duplicate adjacent chunks.
      if (includedKeys.has(adjacentKey)) {
        continue;
      }

      const adjacentChunk = chunkMap.get(adjacentKey);

      if (!adjacentChunk) {
        continue;
      }

      includedKeys.add(adjacentKey);

      expanded.push({
        ...adjacentChunk,
        sourceRole: "ADJACENT",
        relevanceRank: rankIndex + 1,
        parentChunkId: chunk.id,
        score: null,
        parentScore: primaryScore,
      });
    }
  });

  return expanded;
};

// ========================================
// CONTEXT ORDERING
// ========================================

const orderContextChunks = (chunks) => {
  return [...chunks].sort((a, b) => {
    // Preserve the original relevance ranking.
    const rankA = a.relevanceRank ?? Infinity;
    const rankB = b.relevanceRank ?? Infinity;

    if (rankA !== rankB) {
      return rankA - rankB;
    }

    // Keep PRIMARY chunks before their ADJACENT chunks.
    if (a.sourceRole !== b.sourceRole) {
      return a.sourceRole === "PRIMARY" ? -1 : 1;
    }

    // Keep adjacent chunks in document order.
    if (a.documentId !== b.documentId) {
      return a.documentId - b.documentId;
    }

    return a.chunkIndex - b.chunkIndex;
  });
};

// ========================================
// TOKEN BUDGET MANAGEMENT
// ========================================

const applyTokenBudget = (chunks, tokenBudget = DEFAULT_TOKEN_BUDGET) => {
  if (!Number.isInteger(tokenBudget) || tokenBudget <= 0) {
    throw new Error("Invalid token budget.");
  }

  const selected = [];
  let totalTokens = 0;

  const prioritized = [...chunks].sort((a, b) => {
    if (a.sourceRole !== b.sourceRole) {
      return a.sourceRole === "PRIMARY" ? -1 : 1;
    }

    return (a.relevanceRank ?? Infinity) - (b.relevanceRank ?? Infinity);
  });

  for (const chunk of prioritized) {
    const estimatedTokens = estimateTokens(chunk.content);

    if (estimatedTokens === 0) {
      continue;
    }

    if (totalTokens + estimatedTokens > tokenBudget) {
      continue;
    }

    selected.push({
      ...chunk,
      estimatedTokens,
    });

    totalTokens += estimatedTokens;
  }

  return {
    chunks: orderContextChunks(selected),
    totalTokens,
    tokenBudget,
    remainingTokens: Math.max(0, tokenBudget - totalTokens),
  };
};

// ========================================
// MAIN CONTEXT OPTIMIZER
// ========================================

const optimizeContext = (rankedChunks, allChunks, options = {}) => {
  const {
    intent = "GENERAL",
    tokenBudget = DEFAULT_TOKEN_BUDGET,
    maxTopK = DEFAULT_MAX_TOP_K,
    expansionLimit = DEFAULT_EXPANSION_LIMIT,
  } = options;

  if (!Array.isArray(rankedChunks)) {
    throw new Error("rankedChunks must be an array.");
  }

  if (!Array.isArray(allChunks)) {
    throw new Error("allChunks must be an array.");
  }

  if (!Number.isInteger(maxTopK) || maxTopK <= 0) {
    throw new Error("Invalid maxTopK.");
  }

  if (!Number.isInteger(tokenBudget) || tokenBudget <= 0) {
    throw new Error("Invalid token budget.");
  }

  if (!Number.isInteger(expansionLimit) || expansionLimit < 0) {
    throw new Error("Invalid expansionLimit.");
  }

  const normalizedRankedChunks = rankedChunks.map(normalizeChunk);
  const normalizedAllChunks = allChunks.map(normalizeChunk);

  const dynamicTopK = Math.min(
    getDynamicTopK(intent),
    maxTopK,
    normalizedRankedChunks.length,
  );

  const primaryChunks = normalizedRankedChunks.slice(0, dynamicTopK);

  const expandedChunks = expandAdjacentChunks(
    primaryChunks,
    normalizedAllChunks,
    { expansionLimit },
  );

  const uniqueChunks = removeDuplicateChunks(expandedChunks);

  const budgetResult = applyTokenBudget(uniqueChunks, tokenBudget);

  const adjacentChunks = expandedChunks.filter(
    (chunk) => chunk.sourceRole === "ADJACENT",
  );

  const selectedPrimaryChunks = budgetResult.chunks.filter(
    (chunk) => chunk.sourceRole === "PRIMARY",
  );

  const selectedAdjacentChunks = budgetResult.chunks.filter(
    (chunk) => chunk.sourceRole === "ADJACENT",
  );

  return {
    intent,
    dynamicTopK,

    originalCandidates: rankedChunks.length,
    primaryChunks: primaryChunks.length,

    expandedChunks: expandedChunks.length,
    adjacentChunks: adjacentChunks.length,

    uniqueChunks: uniqueChunks.length,
    selectedChunks: budgetResult.chunks.length,

    selectedPrimaryChunks: selectedPrimaryChunks.length,
    selectedAdjacentChunks: selectedAdjacentChunks.length,

    totalTokens: budgetResult.totalTokens,
    tokenBudget: budgetResult.tokenBudget,
    remainingTokens: budgetResult.remainingTokens,

    chunks: budgetResult.chunks,
  };
};

// ========================================
// EXPORTS
// ========================================

module.exports = {
  optimizeContext,
  estimateTokens,
  getDynamicTopK,
  normalizeChunk,
  removeDuplicateChunks,
  expandAdjacentChunks,
  orderContextChunks,
  applyTokenBudget,
};
