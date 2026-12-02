import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  AlertCircle,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileText,
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
} from "lucide-react";

import {
  evaluationService,
  type EvaluationReport,
  type EvaluationReportFile,
} from "../services/evaluationService";

import "../styles/RAGEvaluation.css";

// ========================================
// TYPES
// ========================================

type JsonObject = Record<string, unknown>;

type Metric = {
  label: string;
  value: number;
  percentage: string;
};

type MethodMetrics = {
  precision: number | null;
  recall: number | null;
  mrr: number | null;
  map: number | null;
};

type IntentAnalyticsItem = {
  intent: string;
  count: number;
  precision: number | null;
  recall: number | null;
  map: number | null;
  answer: number | null;
};

// ========================================
// DATA HELPERS
// ========================================

const asObject = (value: unknown): JsonObject => {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as JsonObject;
  }

  return {};
};

const asArray = (value: unknown): unknown[] => {
  return Array.isArray(value) ? value : [];
};

const getValue = (object: unknown, key: string): unknown => {
  return asObject(object)[key];
};

const getText = (value: unknown, fallback = ""): string => {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return fallback;
};

const getErrorMessage = (error: unknown, fallback: string): string => {
  const response = getValue(error, "response");
  const data = getValue(response, "data");
  const message = getValue(data, "message");

  if (typeof message === "string" && message.trim()) {
    return message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
};

// ========================================
// FORMAT HELPERS
// ========================================

const formatDateTime = (value: string): string => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
};

const formatPercent = (value: unknown): string => {
  const number = Number(value);

  if (!Number.isFinite(number)) return "—";

  return `${(number * 100).toFixed(2)}%`;
};

const formatMetric = (value: unknown, digits = 4): string => {
  const number = Number(value);

  if (!Number.isFinite(number)) return "—";

  return number.toFixed(digits);
};

const getNumber = (value: unknown): number => {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
};

// ========================================
// QUESTION HELPERS
// ========================================

const getScore = (object: unknown, keys: string[]): number | null => {
  const record = asObject(object);

  for (const key of keys) {
    const value = record[key];

    if (
      value !== undefined &&
      value !== null &&
      value !== "" &&
      Number.isFinite(Number(value))
    ) {
      return Number(value);
    }
  }

  return null;
};

const getQuestionText = (question: unknown): string => {
  const value =
    getValue(question, "question") ??
    getValue(question, "query") ??
    getValue(question, "text");

  return getText(value, "Untitled question");
};

const getAnswerText = (question: unknown): string => {
  const answer = getValue(question, "answer");

  const value =
    getValue(answer, "answer") ??
    getValue(answer, "text") ??
    answer ??
    getValue(question, "generatedAnswer");

  return getText(value, "No answer available.");
};

const getQuestionEvaluation = (question: unknown): JsonObject => {
  return asObject(
    getValue(question, "answerEvaluation") ??
      getValue(question, "evaluation") ??
      getValue(getValue(question, "answer"), "evaluation"),
  );
};

const getQuestionRetrieval = (question: unknown): JsonObject => {
  return asObject(
    getValue(question, "retrieval") ?? getValue(question, "retrievalResult"),
  );
};

const getQuestionSources = (question: unknown): unknown[] => {
  const answer = asObject(getValue(question, "answer"));

  const candidates = [
    answer.sources,
    getValue(question, "sources"),
    getValue(question, "answerEvaluation") &&
      getValue(getValue(question, "answerEvaluation"), "sources"),
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      return candidate;
    }
  }

  return [];
};

const getIntent = (question: unknown): string => {
  return getText(getValue(question, "intent"), "UNKNOWN").toUpperCase();
};

// ========================================
// RETRIEVAL HELPERS
// ========================================

const getMethodMetrics = (value: unknown): MethodMetrics => {
  const record = asObject(value);
  const metrics = asObject(record.metrics ?? value);

  return {
    precision: getScore(metrics, ["precisionAtK", "precision", "precisionAt5"]),

    recall: getScore(metrics, ["recallAtK", "recall", "recallAt5"]),

    mrr: getScore(metrics, ["mrr", "meanReciprocalRank"]),

    map: getScore(metrics, ["averagePrecisionAtK", "map", "mapAtK", "mapAt5"]),
  };
};

const methodLabels: Record<string, string> = {
  semantic: "Semantic",
  semanticKeyword: "Semantic + Keyword",
  semanticIntent: "Semantic + Intent",
  bm25: "BM25",
  hybrid: "Hybrid",
};

// ========================================
// METRIC CARD
// ========================================

function MetricCard({
  label,
  value,
  detail,
  icon,
  accent,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  accent: string;
}) {
  return (
    <div className="rag-metric-card">
      <div className="rag-metric-top">
        <span>{label}</span>

        <div className={`rag-metric-icon ${accent}`}>{icon}</div>
      </div>

      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

// ========================================
// MAIN COMPONENT
// ========================================

function RAGEvaluation() {
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [reports, setReports] = useState<EvaluationReportFile[]>([]);
  const [selectedFilename, setSelectedFilename] = useState("");
  const [selectedQuestion, setSelectedQuestion] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState("");

  // ========================================
  // LOAD DASHBOARD
  // ========================================

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [history, latest] = await Promise.all([
        evaluationService.getReports(),
        evaluationService.getLatestReport(),
      ]);

      setReports(history);
      setSelectedFilename(latest.filename);
      setReport(latest.report);
      setSelectedQuestion(0);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Unable to load evaluation dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  // ========================================
  // INITIAL DATA FETCH
  // ========================================

  useEffect(() => {
    let cancelled = false;

    const fetchInitialDashboard = async () => {
      try {
        const [history, latest] = await Promise.all([
          evaluationService.getReports(),
          evaluationService.getLatestReport(),
        ]);

        if (cancelled) return;

        setReports(history);
        setSelectedFilename(latest.filename);
        setReport(latest.report);
        setSelectedQuestion(0);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(
            getErrorMessage(err, "Unable to load evaluation dashboard."),
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchInitialDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  // ========================================
  // CHANGE REPORT
  // ========================================

  const changeReport = async (filename: string) => {
    if (!filename || filename === selectedFilename) return;

    try {
      setReportLoading(true);
      setError("");

      const result = await evaluationService.getReportByFilename(filename);

      setReport(result.report);
      setSelectedFilename(result.filename);
      setSelectedQuestion(0);
    } catch (err: unknown) {
      setError(
        getErrorMessage(err, "Unable to load selected evaluation report."),
      );
    } finally {
      setReportLoading(false);
    }
  };

  // ========================================
  // REPORT DATA
  // ========================================

  const summary = asObject(report?.summary);

  const retrievalSummary = asObject(summary.retrieval);
  const answerSummary = asObject(summary.answer);
  const citationAudit = asObject(summary.citationAudit);

  const questions = useMemo(
    () => asArray(report?.questions).map(asObject),
    [report],
  );

  const retrievalComparison = useMemo(
    () => asObject(report?.retrievalComparison),
    [report],
  );

  const metadata = asObject(report?.metadata);
  const configuration = asObject(report?.configuration);

  const retrievalConfig = asObject(configuration.retrieval);
  const answerConfig = asObject(configuration.answer);

  // ========================================
  // RETRIEVAL ANALYTICS
  // ========================================

  const retrievalMethods = useMemo(() => {
    return Object.entries(methodLabels).map(([key, label]) => ({
      key,
      label,
      ...getMethodMetrics(retrievalComparison[key]),
    }));
  }, [retrievalComparison]);

  // ========================================
  // ANSWER QUALITY
  // ========================================

  const answerMetrics: Metric[] = [
    {
      label: "Faithfulness",
      value: getNumber(answerSummary.faithfulness),
      percentage: formatPercent(answerSummary.faithfulness),
    },
    {
      label: "Answer Relevance",
      value: getNumber(answerSummary.answerRelevance),
      percentage: formatPercent(answerSummary.answerRelevance),
    },
    {
      label: "Completeness",
      value: getNumber(answerSummary.completeness),
      percentage: formatPercent(answerSummary.completeness),
    },
    {
      label: "Citation Accuracy",
      value: getNumber(answerSummary.citationAccuracy),
      percentage: formatPercent(answerSummary.citationAccuracy),
    },
  ];

  // ========================================
  // INTENT ANALYTICS
  // ========================================

  const intentAnalytics = useMemo((): IntentAnalyticsItem[] => {
    const groups: Record<string, JsonObject[]> = {};

    questions.forEach((question) => {
      const intent = getIntent(question);

      if (!groups[intent]) {
        groups[intent] = [];
      }

      groups[intent].push(question);
    });

    return Object.entries(groups).map(([intent, items]) => {
      const precisionValues: number[] = [];
      const recallValues: number[] = [];
      const mapValues: number[] = [];
      const answerValues: number[] = [];

      items.forEach((question) => {
        const retrieval = getQuestionRetrieval(question);

        const comparison = asObject(
          getValue(question, "retrievalMethodComparison"),
        );

        const semantic = asObject(retrieval.semantic ?? comparison.semantic);

        const metrics = getMethodMetrics(semantic);

        if (metrics.precision !== null) {
          precisionValues.push(metrics.precision);
        }

        if (metrics.recall !== null) {
          recallValues.push(metrics.recall);
        }

        if (metrics.map !== null) {
          mapValues.push(metrics.map);
        }

        const evaluation = getQuestionEvaluation(question);

        const overall = getScore(evaluation, [
          "overallScore",
          "overall",
          "score",
        ]);

        if (overall !== null) {
          answerValues.push(overall);
        }
      });

      const average = (values: number[]): number | null => {
        return values.length
          ? values.reduce((sum, value) => sum + value, 0) / values.length
          : null;
      };

      return {
        intent,
        count: items.length,
        precision: average(precisionValues),
        recall: average(recallValues),
        map: average(mapValues),
        answer: average(answerValues),
      };
    });
  }, [questions]);

  // ========================================
  // QUESTION SEARCH
  // ========================================

  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) return questions;

    return questions.filter((question) => {
      return (
        getQuestionText(question).toLowerCase().includes(query) ||
        getIntent(question).toLowerCase().includes(query)
      );
    });
  }, [questions, searchQuery]);

  const activeQuestion =
    filteredQuestions[selectedQuestion] ?? filteredQuestions[0] ?? null;

  const activeEvaluation = activeQuestion
    ? getQuestionEvaluation(activeQuestion)
    : {};

  const activeRetrieval = activeQuestion
    ? getQuestionRetrieval(activeQuestion)
    : {};

  const activeSources = activeQuestion
    ? getQuestionSources(activeQuestion)
    : [];

  const sourceDiagnostics = activeSources.map((source, index) => {
    const record = asObject(source);

    const content =
      record.content ?? record.chunkContent ?? record.text ?? record.snippet;

    return {
      sourceNumber: getText(record.sourceNumber, String(index + 1)),
      chunkId: getText(record.chunkId, "—"),
      hasContent: typeof content === "string" && content.length > 0,
      contentLength: typeof content === "string" ? content.length : 0,
      contentPreview: typeof content === "string" ? content.slice(0, 100) : "",
    };
  });
  // ========================================
  // ACTIVE QUESTION SCORES
  // ========================================

  const evaluationScores = asObject(activeEvaluation.scores);

  const activeScores = [
    {
      label: "Faithfulness",
      value:
        getScore(evaluationScores, ["faithfulness"]) ??
        getScore(activeEvaluation, ["faithfulness"]),
    },
    {
      label: "Answer Relevance",
      value:
        getScore(evaluationScores, ["answerRelevance", "relevance"]) ??
        getScore(activeEvaluation, ["answerRelevance", "relevance"]),
    },
    {
      label: "Completeness",
      value:
        getScore(evaluationScores, ["completeness"]) ??
        getScore(activeEvaluation, ["completeness"]),
    },
    {
      label: "Citation Accuracy",
      value:
        getScore(evaluationScores, ["citationAccuracy", "citation"]) ??
        getScore(activeEvaluation, ["citationAccuracy", "citation"]),
    },
  ];
  const generatedAt = getText(metadata.generatedAt ?? metadata.createdAt);

  const totalQuestions = metadata.totalQuestions ?? questions.length;

  const completed = summary.completed ?? questions.length;
  const failed = summary.failed ?? 0;

  const bestMethod = getText(retrievalSummary.bestMethod, "—");

  const selectionMetric = getText(retrievalSummary.selectionMetric, "MAP@5");

  const invalidCitationQuestions = getNumber(
    citationAudit.invalidCitationQuestions,
  );

  // ========================================
  // LOADING STATE
  // ========================================

  if (loading) {
    return (
      <div className="rag-loading">
        <RefreshCw className="spin" size={24} />
        <p>Loading RAG evaluation data...</p>
      </div>
    );
  }

  // ========================================
  // ERROR STATE
  // ========================================

  if (error && !report) {
    return (
      <div className="rag-error-state">
        <AlertCircle size={32} />

        <h3>Evaluation data unavailable</h3>

        <p>{error}</p>

        <button onClick={() => void loadDashboard()}>
          <RefreshCw size={16} />
          Retry
        </button>
      </div>
    );
  }

  // ========================================
  // EMPTY STATE
  // ========================================

  if (!report) {
    return (
      <div className="rag-empty-state">
        <FileText size={32} />

        <h3>No evaluation report found</h3>

        <p>Run the unified RAG evaluation script to generate a report.</p>
      </div>
    );
  }

  // ========================================
  // MAIN UI
  // ========================================

  return (
    <div className="rag-evaluation-page">
      {/* PAGE HEADER */}

      <div className="rag-page-heading">
        <div>
          <div className="rag-eyebrow">
            <BrainCircuit size={15} />
            AI QUALITY MONITORING
          </div>

          <h1>RAG Evaluation</h1>

          <p>
            Monitor retrieval performance, answer quality, and evaluation
            results from EduMind AI.
          </p>
        </div>

        <div className="rag-heading-actions">
          <label className="rag-report-select">
            <Clock3 size={16} />

            <select
              value={selectedFilename}
              onChange={(event) => void changeReport(event.target.value)}
              disabled={reportLoading}
            >
              {reports.map((item) => (
                <option key={item.filename} value={item.filename}>
                  {item.generatedAt
                    ? formatDateTime(item.generatedAt)
                    : item.filename}
                </option>
              ))}
            </select>

            <ChevronDown size={15} />
          </label>

          <button
            className="rag-refresh-button"
            onClick={() => void loadDashboard()}
            disabled={reportLoading}
            title="Refresh evaluation data"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* INLINE ERROR */}

      {error && (
        <div className="rag-inline-error">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {reportLoading && (
        <div className="rag-report-loading">
          <RefreshCw className="spin" size={15} />
          Loading selected report...
        </div>
      )}

      {/* REPORT META */}

      <div className="rag-report-meta">
        <span>
          <FileText size={14} />
          {getText(metadata.project, "EduMind AI")}
        </span>

        <span>
          <Clock3 size={14} />
          {generatedAt ? formatDateTime(generatedAt) : "Date unavailable"}
        </span>

        <span>
          <BookOpen size={14} />
          {getText(totalQuestions)} questions
        </span>
      </div>

      {/* OVERVIEW */}

      <section className="rag-section">
        <div className="rag-section-heading">
          <div>
            <span className="rag-section-kicker">OVERVIEW</span>

            <h2>Evaluation Summary</h2>
          </div>

          <span className="rag-status-pill">
            <CheckCircle2 size={14} />
            Evaluation completed
          </span>
        </div>

        <div className="rag-metric-grid">
          <MetricCard
            label="Total Questions"
            value={getText(totalQuestions, "0")}
            detail="Evaluation dataset"
            icon={<CircleHelp size={19} />}
            accent="blue"
          />

          <MetricCard
            label="Completed"
            value={getText(completed, "0")}
            detail={`${getText(failed, "0")} failed evaluations`}
            icon={<CheckCircle2 size={19} />}
            accent="purple"
          />

          <MetricCard
            label="Retrieval MAP@5"
            value={formatPercent(
              getValue(retrievalSummary.semantic, "averagePrecisionAtK"),
            )}
            detail={`Best method: ${bestMethod}`}
            icon={<Target size={19} />}
            accent="cyan"
          />

          <MetricCard
            label="Answer Quality"
            value={formatPercent(answerSummary.overallScore)}
            detail="Weighted evaluation score"
            icon={<ShieldCheck size={19} />}
            accent="orange"
          />
        </div>
      </section>

      {/* RETRIEVAL ANALYTICS */}

      <section className="rag-section">
        <div className="rag-section-heading">
          <div>
            <span className="rag-section-kicker">RETRIEVAL PERFORMANCE</span>

            <h2>Retrieval Analytics</h2>

            <p>
              Compare retrieval methods using Precision, Recall, MRR and MAP.
            </p>
          </div>

          <div className="rag-best-method">
            <span>Best method</span>
            <strong>{bestMethod}</strong>
            <small>{selectionMetric}</small>
          </div>
        </div>

        <div className="rag-panel">
          <div className="rag-table-scroll">
            <table className="rag-data-table">
              <thead>
                <tr>
                  <th>Retrieval Method</th>
                  <th>Precision@5</th>
                  <th>Recall@5</th>
                  <th>MRR</th>
                  <th>MAP@5</th>
                </tr>
              </thead>

              <tbody>
                {retrievalMethods.map((method) => {
                  const isBest = method.key === bestMethod.toLowerCase();

                  return (
                    <tr key={method.key}>
                      <td>
                        <div className="rag-method-name">
                          <span
                            className={
                              isBest ? "rag-method-dot best" : "rag-method-dot"
                            }
                          />

                          <strong>{method.label}</strong>

                          {isBest && (
                            <span className="rag-best-label">BEST</span>
                          )}
                        </div>
                      </td>

                      <td>{formatMetric(method.precision)}</td>

                      <td>{formatMetric(method.recall)}</td>

                      <td>{formatMetric(method.mrr)}</td>

                      <td className="rag-highlight-cell">
                        {formatMetric(method.map)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rag-chart-grid">
            {retrievalMethods.map((method) => (
              <div className="rag-method-chart" key={method.key}>
                <div className="rag-method-chart-title">
                  <strong>{method.label}</strong>

                  <span>
                    {method.map === null ? "—" : formatPercent(method.map)}
                  </span>
                </div>

                <div className="rag-progress-track">
                  <div
                    className="rag-progress-fill"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (method.map ?? 0) * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ANSWER QUALITY */}

      <section className="rag-section">
        <div className="rag-section-heading">
          <div>
            <span className="rag-section-kicker">GENERATED ANSWER QUALITY</span>

            <h2>Answer Quality</h2>

            <p>Quality scores evaluated by the AI-as-judge evaluator.</p>
          </div>

          <div className="rag-quality-score">
            <strong>{formatPercent(answerSummary.overallScore)}</strong>

            <span>Overall score</span>
          </div>
        </div>

        <div className="rag-panel rag-quality-panel">
          <div className="rag-quality-grid">
            {answerMetrics.map((metric) => (
              <div className="rag-quality-item" key={metric.label}>
                <div className="rag-quality-item-top">
                  <span>{metric.label}</span>
                  <strong>{metric.percentage}</strong>
                </div>

                <div className="rag-progress-track">
                  <div
                    className="rag-progress-fill"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, metric.value * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rag-citation-audit">
            <div className="rag-audit-icon">
              <ShieldCheck size={20} />
            </div>

            <div>
              <strong>Citation Audit</strong>

              <p>
                {getText(citationAudit.auditedQuestions, "0")} questions audited
                · {getText(citationAudit.invalidCitationQuestions, "0")}{" "}
                questions with invalid citations
              </p>
            </div>

            <span className="rag-audit-success">
              <CheckCircle2 size={15} />

              {invalidCitationQuestions === 0 ? "All valid" : "Review needed"}
            </span>
          </div>
        </div>
      </section>

      {/* INTENT ANALYTICS */}

      <section className="rag-section">
        <div className="rag-section-heading">
          <div>
            <span className="rag-section-kicker">QUERY UNDERSTANDING</span>

            <h2>Intent Analytics</h2>

            <p>Aggregated question performance grouped by detected intent.</p>
          </div>
        </div>

        <div className="rag-panel">
          <div className="rag-table-scroll">
            <table className="rag-data-table">
              <thead>
                <tr>
                  <th>Intent</th>
                  <th>Questions</th>
                  <th>Precision</th>
                  <th>Recall</th>
                  <th>MAP</th>
                  <th>Answer Score</th>
                </tr>
              </thead>

              <tbody>
                {intentAnalytics.map((item) => (
                  <tr key={item.intent}>
                    <td>
                      <strong className="rag-intent-name">{item.intent}</strong>
                    </td>

                    <td>{item.count}</td>

                    <td>
                      {item.precision === null
                        ? "—"
                        : formatPercent(item.precision)}
                    </td>

                    <td>
                      {item.recall === null ? "—" : formatPercent(item.recall)}
                    </td>

                    <td>{item.map === null ? "—" : formatPercent(item.map)}</td>

                    <td>
                      {item.answer === null ? "—" : formatPercent(item.answer)}
                    </td>
                  </tr>
                ))}

                {intentAnalytics.length === 0 && (
                  <tr>
                    <td colSpan={6} className="rag-empty-cell">
                      No intent data available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* QUESTION INSPECTOR */}

      <section className="rag-section">
        <div className="rag-section-heading">
          <div>
            <span className="rag-section-kicker">DETAILED INSPECTION</span>

            <h2>Question Inspector</h2>

            <p>
              Inspect individual questions, answers, sources and evaluation.
            </p>
          </div>

          <div className="rag-question-count">
            {filteredQuestions.length} questions
          </div>
        </div>

        <div className="rag-inspector">
          <aside className="rag-question-list">
            <div className="rag-question-search">
              <Search size={16} />

              <input
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setSelectedQuestion(0);
                }}
                placeholder="Search questions or intent..."
              />
            </div>

            <div className="rag-question-items">
              {filteredQuestions.map((question, index) => (
                <button
                  key={getText(question.id, String(index))}
                  className={`rag-question-item ${
                    activeQuestion === question ? "active" : ""
                  }`}
                  onClick={() => setSelectedQuestion(index)}
                >
                  <span className="rag-question-item-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <span className="rag-question-item-content">
                    <strong>{getQuestionText(question)}</strong>

                    <small>{getIntent(question)}</small>
                  </span>
                </button>
              ))}

              {filteredQuestions.length === 0 && (
                <div className="rag-question-empty">No matching questions.</div>
              )}
            </div>
          </aside>

          <div className="rag-inspector-content">
            {activeQuestion ? (
              <>
                <div className="rag-inspector-heading">
                  <div>
                    <span className="rag-section-kicker">QUESTION DETAIL</span>

                    <h3>{getQuestionText(activeQuestion)}</h3>
                  </div>

                  <span className="rag-intent-badge">
                    {getIntent(activeQuestion)}
                  </span>
                </div>

                <div className="rag-answer-box">
                  <div className="rag-detail-label">
                    <BrainCircuit size={15} />
                    GENERATED ANSWER
                  </div>

                  <p>{getAnswerText(activeQuestion)}</p>
                </div>

                <div className="rag-inspector-subsection">
                  <h4>Answer Evaluation</h4>

                  <div className="rag-inspector-scores">
                    {activeScores.map((score) => (
                      <div key={score.label}>
                        <span>{score.label}</span>

                        <strong>
                          {score.value === null
                            ? "—"
                            : formatPercent(score.value)}
                        </strong>
                      </div>
                    ))}
                  </div>

                  {(activeEvaluation.overallAssessment !== undefined ||
                    activeEvaluation.assessment !== undefined) && (
                    <p className="rag-assessment">
                      {getText(
                        activeEvaluation.overallAssessment ??
                          activeEvaluation.assessment,
                      )}
                    </p>
                  )}

                  {activeEvaluation.details !== undefined && (
                    <div className="rag-evaluation-details">
                      <strong>Evaluation details</strong>

                      <pre>
                        {typeof activeEvaluation.details === "string"
                          ? activeEvaluation.details
                          : JSON.stringify(activeEvaluation.details, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>

                <div className="rag-inspector-subsection">
                  <div className="rag-sources-heading">
                    <div>
                      <h4>Retrieved Sources</h4>
                      <p>
                        Retrieved document chunks used to generate the AI
                        answer.
                      </p>
                    </div>

                    <span className="rag-source-count">
                      {activeSources.length} Sources
                    </span>

                    {import.meta.env.DEV && (
                      <span className="rag-source-count">
                        {
                          sourceDiagnostics.filter((item) => item.hasContent)
                            .length
                        }{" "}
                        with content
                      </span>
                    )}
                  </div>

                  {activeSources.length > 0 ? (
                    <div className="rag-source-list">
                      {activeSources.map((source, index) => {
                        const sourceRecord = asObject(source);

                        const sourceNumber = getText(
                          sourceRecord.sourceNumber,
                          String(index + 1),
                        );

                        const chunkId = getText(sourceRecord.chunkId, "—");

                        const chunkIndex = getText(
                          sourceRecord.chunkIndex,
                          "—",
                        );

                        const documentId = getText(
                          sourceRecord.documentId,
                          "—",
                        );

                        const documentName = getText(
                          sourceRecord.documentName ??
                            sourceRecord.filename ??
                            sourceRecord.title,
                          `Source ${index + 1}`,
                        );

                        const sourceRole = getText(
                          sourceRecord.sourceRole,
                          "UNKNOWN",
                        );

                        const sourceContent = getText(
                          sourceRecord.content ??
                            sourceRecord.chunkContent ??
                            sourceRecord.text ??
                            sourceRecord.snippet,
                          "",
                        );

                        return (
                          <article
                            className="rag-source-item"
                            key={`${chunkId}-${index}`}
                          >
                            <div className="rag-source-number">
                              {sourceNumber}
                            </div>

                            <div className="rag-source-body">
                              <div className="rag-source-header">
                                <div className="rag-source-title">
                                  <FileText size={16} />
                                  <strong>{documentName}</strong>
                                </div>

                                <span
                                  className={`rag-source-role ${
                                    sourceRole.toLowerCase() === "primary"
                                      ? "primary"
                                      : "adjacent"
                                  }`}
                                >
                                  {sourceRole}
                                </span>
                              </div>

                              <div className="rag-source-metadata">
                                <span>Chunk ID: {chunkId}</span>
                                <span>Chunk Index: {chunkIndex}</span>
                                <span>Document ID: {documentId}</span>
                              </div>

                              <div className="rag-source-content">
                                {sourceContent ? (
                                  <p>{sourceContent}</p>
                                ) : (
                                  <p className="rag-source-unavailable">
                                    Source content unavailable.
                                  </p>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="rag-muted">
                      No source information available for this question.
                    </p>
                  )}
                </div>

                <div className="rag-inspector-subsection">
                  <h4>Retrieval Metadata</h4>

                  <pre className="rag-json-preview">
                    {JSON.stringify(activeRetrieval, null, 2)}
                  </pre>
                </div>
              </>
            ) : (
              <div className="rag-question-empty">
                Select a question to inspect its evaluation.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CONFIGURATION */}

      <section className="rag-section">
        <div className="rag-section-heading">
          <div>
            <span className="rag-section-kicker">EXPERIMENT SETTINGS</span>

            <h2>Evaluation Configuration</h2>
          </div>
        </div>

        <div className="rag-panel rag-config-grid">
          <div>
            <span>Total Chunks</span>

            <strong>{getText(retrievalConfig.totalChunks, "—")}</strong>
          </div>

          <div>
            <span>Semantic Top K</span>

            <strong>{getText(retrievalConfig.semanticTopK, "—")}</strong>
          </div>

          <div>
            <span>Final Top K</span>

            <strong>{getText(retrievalConfig.finalTopK, "—")}</strong>
          </div>

          <div>
            <span>Token Budget</span>

            <strong>{getText(answerConfig.tokenBudget, "—")}</strong>
          </div>

          <div>
            <span>Expansion Limit</span>

            <strong>{getText(answerConfig.expansionLimit, "—")}</strong>
          </div>

          <div>
            <span>Similarity Threshold</span>

            <strong>{getText(answerConfig.similarityThreshold, "—")}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}

export default RAGEvaluation;
