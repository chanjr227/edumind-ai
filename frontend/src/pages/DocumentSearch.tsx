import { useState, type FormEvent } from "react";
import {
  ragService,
  formatSimilarityScore,
  type RagSearchResult,
} from "../services/ragService";
import "../styles/DocumentSearch.css";

function DocumentSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RagSearchResult[]>([]);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedQuery = query.trim();

    if (!trimmedQuery) {
      setError("Masukkan pertanyaan atau kata kunci terlebih dahulu.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setHasSearched(false);
      setResults([]);

      const response = await ragService.searchDocuments(trimmedQuery);

      setResults(response.results);
      setSearchedQuery(response.query);
      setHasSearched(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat melakukan pencarian.";

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setQuery("");
    setResults([]);
    setSearchedQuery("");
    setError("");
    setHasSearched(false);
  };

  const handleSuggestion = (suggestion: string) => {
    setQuery(suggestion);
  };

  return (
    <div className="document-search-page">
      {/* PAGE HEADER */}
      <div className="document-search-header">
        <div>
          <div className="document-search-breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <span>AI Knowledge</span>
          </div>

          <h1>Semantic Search</h1>

          <p>
            Temukan informasi dari dokumen pembelajaran menggunakan pencarian
            berbasis kecerdasan semantik.
          </p>
        </div>

        <div className="document-search-header-icon">
          <span>✦</span>
        </div>
      </div>

      {/* SEARCH SECTION */}
      <section className="document-search-panel">
        <div className="document-search-panel-heading">
          <div className="document-search-heading-icon">
            <span>⌕</span>
          </div>

          <div>
            <h2>Search Knowledge Base</h2>
            <p>
              Ajukan pertanyaan berdasarkan materi PDF yang telah kamu unggah.
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch}>
          <div className="document-search-input-wrapper">
            <span className="document-search-input-icon">⌕</span>

            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Contoh: Apa saja komponen utama Internet of Things?"
              disabled={loading}
            />

            {query && (
              <button
                type="button"
                className="document-search-clear-input"
                onClick={() => setQuery("")}
                disabled={loading}
                aria-label="Clear search input"
              >
                ×
              </button>
            )}

            <button
              type="submit"
              className="document-search-submit"
              disabled={loading || !query.trim()}
            >
              {loading ? (
                <>
                  <span className="document-search-button-spinner" />
                  Searching...
                </>
              ) : (
                <>
                  <span>⌕</span>
                  Search
                </>
              )}
            </button>
          </div>
        </form>

        <div className="document-search-suggestions">
          <span>Try asking:</span>

          <button
            type="button"
            onClick={() => handleSuggestion("Apa itu Internet of Things?")}
            disabled={loading}
          >
            Apa itu Internet of Things?
          </button>

          <button
            type="button"
            onClick={() => handleSuggestion("Apa saja komponen utama IoT?")}
            disabled={loading}
          >
            Komponen utama IoT
          </button>

          <button
            type="button"
            onClick={() =>
              handleSuggestion(
                "Contoh penerapan IoT dalam kehidupan sehari-hari",
              )
            }
            disabled={loading}
          >
            Contoh penerapan IoT
          </button>
        </div>

        {error && (
          <div className="document-search-error">
            <span>!</span>
            <p>{error}</p>
          </div>
        )}
      </section>

      {/* INITIAL STATE */}
      {!loading && !hasSearched && !error && (
        <section className="document-search-empty">
          <div className="document-search-empty-icon">
            <span>⌕</span>
          </div>

          <h2>Explore Your Knowledge Base</h2>

          <p>
            Mulai pencarian untuk menemukan bagian materi yang paling relevan
            dari dokumen pembelajaranmu.
          </p>

          <div className="document-search-features">
            <div>
              <span className="feature-icon">◈</span>
              <strong>Semantic Matching</strong>
              <small>Memahami kemiripan makna pertanyaan.</small>
            </div>

            <div>
              <span className="feature-icon">◎</span>
              <strong>Relevant Sources</strong>
              <small>Menemukan sumber materi yang sesuai.</small>
            </div>

            <div>
              <span className="feature-icon">▤</span>
              <strong>Context Preview</strong>
              <small>Melihat potongan teks dari dokumen.</small>
            </div>
          </div>
        </section>
      )}

      {/* LOADING STATE */}
      {loading && (
        <section className="document-search-loading">
          <div className="document-search-loading-spinner" />
          <h3>Searching your documents...</h3>
          <p>
            AI sedang membandingkan pertanyaan dengan materi yang tersimpan.
          </p>
        </section>
      )}

      {/* RESULTS */}
      {!loading && hasSearched && (
        <section className="document-search-results">
          <div className="document-search-results-header">
            <div>
              <h2>Search Results</h2>
              <p>
                Hasil pencarian untuk <strong>"{searchedQuery}"</strong>
              </p>
            </div>

            <div className="document-search-results-count">
              {results.length} {results.length === 1 ? "result" : "results"}
            </div>
          </div>

          {results.length > 0 ? (
            <div className="document-search-result-list">
              {results.map((result, index) => (
                <article
                  className="document-search-result-card"
                  key={result.chunkId}
                >
                  <div className="document-search-result-top">
                    <div className="document-search-result-number">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                    </div>

                    <div className="document-search-result-source">
                      <div className="document-search-file-icon">PDF</div>

                      <div>
                        <strong>{result.document.originalName}</strong>
                        <small>Chunk #{result.chunkIndex + 1}</small>
                      </div>
                    </div>

                    <div className="document-search-score">
                      <strong>{formatSimilarityScore(result.score)}</strong>
                      <small>Similarity</small>
                    </div>
                  </div>

                  <div className="document-search-score-track">
                    <div
                      className="document-search-score-fill"
                      style={{
                        width: `${Math.min(
                          Math.max(result.score * 100, 0),
                          100,
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="document-search-result-content">
                    <div className="document-search-preview-label">
                      <span>▤</span>
                      CONTENT PREVIEW
                    </div>

                    <p>{result.content}</p>
                  </div>

                  <div className="document-search-result-footer">
                    <span>
                      <span className="document-search-footer-dot" />
                      Source #{result.document.id}
                    </span>

                    <span>Chunk ID: {result.chunkId}</span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="document-search-no-results">
              <div>⌕</div>
              <h3>No relevant results found</h3>
              <p>
                Tidak ditemukan potongan materi yang relevan. Coba gunakan
                pertanyaan atau kata kunci lain.
              </p>

              <button type="button" onClick={handleClear}>
                Clear Search
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default DocumentSearch;
