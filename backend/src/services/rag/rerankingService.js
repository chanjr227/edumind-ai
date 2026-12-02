const { tokenizeText } = require("./textChunker");

// ========================================
// CONFIGURATION
// ========================================

const RERANKING_WEIGHTS = {
  semantic: 0.75,
  keyword: 0.15,
  intent: 0.1,
};

// ========================================
// INTENT-AWARE CONTENT PROFILES
// ========================================

const INTENT_PROFILES = {
  DEFINITION: [
    {
      weight: 0.45,
      patterns: [
        /\bdefinisi\b/i,
        /\bpengertian\b/i,
        /\bdidefinisikan\b/i,
        /\bwhat is\b/i,
      ],
    },
    {
      weight: 0.35,
      patterns: [
        /\badalah\b/i,
        /\bmerupakan\b/i,
        /\byaitu\b/i,
        /\bdiartikan\b/i,
      ],
    },
    {
      weight: 0.2,
      patterns: [
        /\bkonsep dimana\b/i,
        /\bkonsep yang\b/i,
        /\bistilah yang digunakan\b/i,
      ],
    },
  ],

  COMPONENTS: [
    {
      weight: 0.4,
      patterns: [
        /\bterdiri dari\b/i,
        /\belemen inti\b/i,
        /\bkomponen utama\b/i,
        /\bmeliputi\b/i,
      ],
    },
    {
      weight: 0.35,
      patterns: [
        /\bsensor\b/i,
        /\baktuator\b/i,
        /\bkonektivitas\b/i,
        /\bpemrosesan data\b/i,
      ],
    },
    {
      weight: 0.25,
      patterns: [
        /\bantarmuka pengguna\b/i,
        /\buser interface\b/i,
        /\bplatform\b/i,
        /\barsitektur\b/i,
      ],
    },
  ],

  FUNCTION: [
    {
      weight: 0.4,
      patterns: [
        /\bberfungsi\b/i,
        /\bbertugas\b/i,
        /\bdigunakan untuk\b/i,
        /\bmemiliki fungsi\b/i,
      ],
    },
    {
      weight: 0.35,
      patterns: [
        /\bmengumpulkan data\b/i,
        /\bmengendalikan\b/i,
        /\bmengontrol\b/i,
        /\bmenggerakkan\b/i,
      ],
    },
    {
      weight: 0.25,
      patterns: [
        /\bmenerima perintah\b/i,
        /\bmengirimkan data\b/i,
        /\bmelakukan tindakan\b/i,
        /\bmemungkinkan sistem\b/i,
      ],
    },
  ],

  EXAMPLES: [
    {
      weight: 0.5,
      patterns: [
        /\bcontoh\b/i,
        /\bmisalnya\b/i,
        /\bcontoh penerapan\b/i,
        /\bstudi kasus\b/i,
      ],
    },
    {
      weight: 0.3,
      patterns: [/\bpenerapan\b/i, /\bimplementasi\b/i, /\baplikasi\b/i],
    },
    {
      weight: 0.2,
      patterns: [
        /\bdalam kehidupan\b/i,
        /\bsmart home\b/i,
        /\bsmart city\b/i,
        /\bseperti\b/i,
      ],
    },
  ],

  BENEFITS: [
    {
      weight: 0.45,
      patterns: [
        /\bmanfaat\b/i,
        /\bkeuntungan\b/i,
        /\bkelebihan\b/i,
        /\bdampak positif\b/i,
      ],
    },
    {
      weight: 0.3,
      patterns: [
        /\befisiensi\b/i,
        /\bmempermudah\b/i,
        /\bmeningkatkan\b/i,
        /\bmengurangi\b/i,
      ],
    },
    {
      weight: 0.25,
      patterns: [
        /\botomatisasi\b/i,
        /\bpemantauan jarak jauh\b/i,
        /\bkontrol jarak jauh\b/i,
        /\bmenghemat waktu\b/i,
      ],
    },
  ],

  EXPLANATION: [
    {
      weight: 0.35,
      patterns: [
        /cara kerja/i,
        /mekanisme/i,
        /proses kerja/i,
        /bekerja melalui/i,
      ],
    },
    {
      weight: 0.35,
      patterns: [/setelah/i, /kemudian/i, /selanjutnya/i, /ketika/i],
    },
    {
      weight: 0.3,
      patterns: [/dikirim/i, /diproses/i, /dianalisis/i, /diubah menjadi/i],
    },
  ],

  COMPARISON: [
    {
      weight: 0.4,
      patterns: [
        /\bperbedaan\b/i,
        /\bberbeda\b/i,
        /\bsedangkan\b/i,
        /\bdibandingkan\b/i,
      ],
    },
    {
      weight: 0.35,
      patterns: [
        /\bjarak pendek\b/i,
        /\bjarak jauh\b/i,
        /\banalog\b/i,
        /\bdigital\b/i,
      ],
    },
    {
      weight: 0.25,
      patterns: [
        /\bkeunggulan\b/i,
        /\bkelemahan\b/i,
        /\bkarakteristik\b/i,
        /\bsementara\b/i,
      ],
    },
  ],
};

// ========================================
// TEXT NORMALIZATION
// ========================================

const normalizeTokens = (text) => {
  const tokens = tokenizeText(text || "");

  if (!Array.isArray(tokens)) {
    return [];
  }

  return tokens
    .map((token) => String(token).toLowerCase().trim())
    .filter(Boolean);
};

const normalizeIntentText = (text) => {
  const original = String(text || "");

  const spaced = original
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .toLowerCase();

  return {
    spaced,
    compact: spaced.replace(/[^a-z0-9]/g, ""),
  };
};

// ========================================
// INTENT PATTERN MATCHING
// ========================================

const matchesIntentPattern = (pattern, normalizedText) => {
  if (!(pattern instanceof RegExp)) {
    return false;
  }

  if (
    !normalizedText ||
    typeof normalizedText.spaced !== "string" ||
    typeof normalizedText.compact !== "string"
  ) {
    return false;
  }

  // Normal text matching.
  pattern.lastIndex = 0;

  if (pattern.test(normalizedText.spaced)) {
    return true;
  }

  // Compact text matching for PDF extraction artifacts.
  const compactSource = pattern.source
    .replace(/\\b/g, "")
    .replace(/\s+/g, "")
    .replace(/\\s/g, "");

  const compactPattern = new RegExp(
    compactSource,
    pattern.flags.replace("g", "").replace("y", ""),
  );

  return compactPattern.test(normalizedText.compact);
};

// ========================================
// KEYWORD SCORE
// ========================================

const calculateKeywordScore = (query, content) => {
  const queryTokens = [...new Set(normalizeTokens(query))];

  if (queryTokens.length === 0) {
    return 0;
  }

  const contentTokens = new Set(normalizeTokens(content));

  const matchedTokens = queryTokens.filter((token) => contentTokens.has(token));

  return Number((matchedTokens.length / queryTokens.length).toFixed(6));
};

// ========================================
// CONTENT RELEVANCE SCORE
// ========================================

const calculateIntentScore = (content, intent) => {
  const profile = INTENT_PROFILES[intent];

  if (!profile || !Array.isArray(profile)) {
    return 0;
  }

  const normalizedText = normalizeIntentText(content);

  if (!normalizedText.spaced.trim()) {
    return 0;
  }

  let score = 0;

  for (const group of profile) {
    const matched = group.patterns.some((pattern) =>
      matchesIntentPattern(pattern, normalizedText),
    );

    if (matched) {
      score += group.weight;
    }
  }

  return Number(Math.min(score, 1).toFixed(6));
};

// ========================================
// FINAL RERANKING SCORE
// ========================================

const calculateRerankScore = ({ semanticScore, keywordScore, intentScore }) => {
  return Number(
    (
      semanticScore * RERANKING_WEIGHTS.semantic +
      keywordScore * RERANKING_WEIGHTS.keyword +
      intentScore * RERANKING_WEIGHTS.intent
    ).toFixed(6),
  );
};

// ========================================
// RERANK CANDIDATES
// ========================================

const rerankCandidates = (candidates, query, intent) => {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }

  return candidates
    .map((chunk) => {
      const keywordScore = calculateKeywordScore(query, chunk.content);

      const intentScore = calculateIntentScore(chunk.content, intent);

      const rerankScore = calculateRerankScore({
        semanticScore: chunk.semanticScore,
        keywordScore,
        intentScore,
      });

      return {
        ...chunk,
        keywordScore,
        intentScore,
        rerankScore,
        score: rerankScore,
      };
    })
    .sort(
      (a, b) =>
        b.rerankScore - a.rerankScore || b.semanticScore - a.semanticScore,
    )
    .map((chunk, index) => ({
      ...chunk,
      relevanceRank: index + 1,
    }));
};

// ========================================
// EXPORTS
// ========================================

module.exports = {
  RERANKING_WEIGHTS,
  INTENT_PROFILES,
  normalizeTokens,
  normalizeIntentText,
  matchesIntentPattern,
  calculateKeywordScore,
  calculateIntentScore,
  calculateRerankScore,
  rerankCandidates,
};
