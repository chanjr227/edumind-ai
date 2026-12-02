import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ragService,
  formatFileSize,
  formatDocumentDate,
  type RagDocument,
  type RagDocumentDetail,
} from "../services/ragService";
import "../styles/Documents.css";

type StatusFilter = "ALL" | RagDocument["status"];
type SortOption = "NEWEST" | "OLDEST" | "NAME_ASC" | "NAME_DESC";

function Documents() {
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Search, filter, and sorting
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sortOption, setSortOption] = useState<SortOption>("NEWEST");

  // Document detail modal
  const [selectedDocument, setSelectedDocument] =
    useState<RagDocumentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ========================================
  // LOAD DOCUMENTS
  // ========================================

  const loadDocuments = useCallback(async () => {
    try {
      const data = await ragService.getDocuments();

      setDocuments(data);
      setError("");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Gagal mengambil daftar dokumen.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let cancelled = false;

    const fetchInitialDocuments = async () => {
      try {
        const data = await ragService.getDocuments();

        if (!cancelled) {
          setDocuments(data);
          setError("");
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message =
            err instanceof Error
              ? err.message
              : "Gagal mengambil daftar dokumen.";

          setError(message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchInitialDocuments();

    return () => {
      cancelled = true;
    };
  }, []);
  // ========================================
  // UPLOAD DOCUMENT
  // ========================================

  const handleUpload = async (file?: File) => {
    if (!file) return;

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Format file tidak valid. Silakan pilih file PDF.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Ukuran file maksimal adalah 10 MB.");
      return;
    }

    try {
      setError("");
      setSuccess("");
      setUploading(true);
      setUploadProgress(0);

      const result = await ragService.uploadDocument(file, setUploadProgress);

      setSuccess(
        `${result.document.originalName} berhasil diproses menjadi ${result.totalChunks} chunks.`,
      );

      await loadDocuments();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal mengunggah dokumen.";

      setError(message);
    } finally {
      setUploading(false);
      setUploadProgress(0);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    void handleUpload(event.target.files?.[0]);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);

    if (uploading) return;

    void handleUpload(event.dataTransfer.files?.[0]);
  };

  // ========================================
  // DOCUMENT DETAIL
  // ========================================

  const handleViewDetails = async (document: RagDocument) => {
    try {
      setSelectedDocument(null);
      setDetailError("");
      setDetailLoading(true);

      const detail = await ragService.getDocumentDetail(document.id);

      setSelectedDocument(detail);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal mengambil detail dokumen.";

      setDetailError(message);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDocumentDetail = () => {
    setSelectedDocument(null);
    setDetailError("");
    setDetailLoading(false);
  };

  // ========================================
  // DELETE DOCUMENT
  // ========================================

  const handleDelete = async (document: RagDocument) => {
    const confirmed = window.confirm(
      `Apakah kamu yakin ingin menghapus "${document.originalName}"? Semua chunks dan embedding dokumen ini juga akan dihapus.`,
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      setDeletingId(document.id);

      await ragService.deleteDocument(document.id);

      setDocuments((previous) =>
        previous.filter((item) => item.id !== document.id),
      );

      if (selectedDocument?.id === document.id) {
        closeDocumentDetail();
      }

      setSuccess(`${document.originalName} berhasil dihapus.`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal menghapus dokumen.";

      setError(message);
    } finally {
      setDeletingId(null);
    }
  };

  // ========================================
  // SEARCH, FILTER, AND SORTING
  // ========================================

  const filteredDocuments = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const result = documents.filter((document) => {
      const matchesSearch = document.originalName
        .toLowerCase()
        .includes(normalizedQuery);

      const matchesStatus =
        statusFilter === "ALL" || document.status === statusFilter;

      return matchesSearch && matchesStatus;
    });

    return result.sort((a, b) => {
      switch (sortOption) {
        case "OLDEST":
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );

        case "NAME_ASC":
          return a.originalName.localeCompare(b.originalName);

        case "NAME_DESC":
          return b.originalName.localeCompare(a.originalName);

        case "NEWEST":
        default:
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
      }
    });
  }, [documents, searchQuery, statusFilter, sortOption]);

  // ========================================
  // STATISTICS
  // ========================================

  const totalPages = documents.reduce(
    (total, document) => total + (document.pageCount || 0),
    0,
  );

  const totalChunks = documents.reduce(
    (total, document) => total + document._count.chunks,
    0,
  );

  const readyDocuments = documents.filter(
    (document) => document.status === "READY",
  ).length;

  // ========================================
  // HELPERS
  // ========================================

  const getStatusLabel = (status: RagDocument["status"]) => {
    switch (status) {
      case "READY":
        return "Ready";

      case "PROCESSING":
        return "Processing";

      case "FAILED":
        return "Failed";

      default:
        return status;
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setSortOption("NEWEST");
  };

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="documents-page">
      {/* HEADER */}
      <div className="documents-header">
        <div>
          <div className="documents-breadcrumb">
            Workspace <span>/</span> Documents
          </div>

          <h1>Document Management</h1>

          <p>
            Kelola dokumen pembelajaran yang digunakan EduMind AI untuk
            memberikan jawaban berdasarkan materi kamu.
          </p>
        </div>

        <button
          className="documents-upload-button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          <span>＋</span>
          Upload Document
        </button>
      </div>

      {/* ALERT */}
      {error && (
        <div className="documents-alert documents-alert-error">
          <span>!</span>
          {error}

          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {success && (
        <div className="documents-alert documents-alert-success">
          <span>✓</span>
          {success}

          <button onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      {/* STATISTICS */}
      <div className="documents-stats">
        <div className="documents-stat-card">
          <div className="documents-stat-icon purple">▤</div>

          <div>
            <span>Total Documents</span>
            <strong>{documents.length}</strong>
            <small>Dokumen terunggah</small>
          </div>
        </div>

        <div className="documents-stat-card">
          <div className="documents-stat-icon blue">▧</div>

          <div>
            <span>Total Pages</span>
            <strong>{totalPages.toLocaleString("id-ID")}</strong>
            <small>Halaman materi</small>
          </div>
        </div>

        <div className="documents-stat-card">
          <div className="documents-stat-icon cyan">⌘</div>

          <div>
            <span>Total Chunks</span>
            <strong>{totalChunks.toLocaleString("id-ID")}</strong>
            <small>Potongan teks untuk RAG</small>
          </div>
        </div>

        <div className="documents-stat-card">
          <div className="documents-stat-icon green">✓</div>

          <div>
            <span>Ready Documents</span>
            <strong>{readyDocuments}</strong>
            <small>Siap digunakan AI</small>
          </div>
        </div>
      </div>

      {/* UPLOAD SECTION */}
      <section className="documents-upload-section">
        <div className="documents-section-heading">
          <div>
            <h2>Upload Learning Material</h2>
            <p>Tambahkan materi PDF ke knowledge base EduMind AI.</p>
          </div>

          <span className="documents-file-limit">PDF · Max 10 MB</span>
        </div>

        <div
          className={`documents-dropzone ${
            dragging ? "dragging" : ""
          } ${uploading ? "uploading" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();

            if (!uploading) {
              setDragging(true);
            }
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            setDragging(false);
          }}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileChange}
            hidden
            disabled={uploading}
          />

          <div className="documents-upload-icon">↑</div>

          {uploading ? (
            <div className="documents-upload-progress">
              <h3>Uploading and processing document...</h3>

              <p>Mohon tunggu, materi sedang diproses oleh sistem RAG.</p>

              <div className="documents-progress-track">
                <div
                  className="documents-progress-fill"
                  style={{
                    width: `${uploadProgress}%`,
                  }}
                />
              </div>

              <span>{uploadProgress}% uploaded</span>
            </div>
          ) : (
            <>
              <h3>Drag and drop your PDF here</h3>

              <p>atau pilih dokumen dari perangkat kamu</p>

              <button
                type="button"
                className="documents-browse-button"
                onClick={() => fileInputRef.current?.click()}
              >
                Browse Files
              </button>

              <small>PDF files only · Maximum file size 10 MB</small>
            </>
          )}
        </div>
      </section>

      {/* DOCUMENT LIST */}
      <section className="documents-list-section">
        <div className="documents-section-heading">
          <div>
            <h2>Your Documents</h2>

            <p>Semua materi pembelajaran yang sudah kamu unggah.</p>
          </div>

          <button
            className="documents-refresh-button"
            onClick={() => {
              setLoading(true);
              void loadDocuments();
            }}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </div>

        {/* SEARCH AND FILTER */}
        <div className="documents-toolbar">
          <div className="documents-search">
            <span>⌕</span>

            <input
              type="search"
              placeholder="Cari nama dokumen..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Cari nama dokumen"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Hapus pencarian"
              >
                ×
              </button>
            )}
          </div>

          <select
            className="documents-filter-select"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            aria-label="Filter status dokumen"
          >
            <option value="ALL">Semua Status</option>
            <option value="READY">Ready</option>
            <option value="PROCESSING">Processing</option>
            <option value="FAILED">Failed</option>
          </select>

          <select
            className="documents-filter-select"
            value={sortOption}
            onChange={(event) =>
              setSortOption(event.target.value as SortOption)
            }
            aria-label="Urutkan dokumen"
          >
            <option value="NEWEST">Terbaru</option>
            <option value="OLDEST">Terlama</option>
            <option value="NAME_ASC">Nama A–Z</option>
            <option value="NAME_DESC">Nama Z–A</option>
          </select>
        </div>

        {/* RESULTS */}
        <div className="documents-results-info">
          Menampilkan <strong>{filteredDocuments.length}</strong> dari{" "}
          <strong>{documents.length}</strong> dokumen
        </div>

        {/* TABLE */}
        <div className="documents-table-wrapper">
          <table className="documents-table">
            <thead>
              <tr>
                <th>Document</th>
                <th>Size</th>
                <th>Pages</th>
                <th>Chunks</th>
                <th>Status</th>
                <th>Uploaded</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="documents-empty">
                    Loading documents...
                  </td>
                </tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="documents-empty">
                    <div className="documents-empty-icon">▤</div>

                    <strong>
                      {documents.length === 0
                        ? "No documents yet"
                        : "No matching documents"}
                    </strong>

                    <span>
                      {documents.length === 0
                        ? "Upload PDF pertama kamu untuk memulai."
                        : "Coba ubah kata kunci pencarian atau filter status."}
                    </span>

                    {documents.length > 0 && (
                      <button
                        className="documents-reset-button"
                        onClick={resetFilters}
                      >
                        Reset Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((document) => (
                  <tr key={document.id}>
                    <td>
                      <div className="documents-file-cell">
                        <div className="documents-pdf-icon">PDF</div>

                        <div>
                          <strong>{document.originalName}</strong>
                          <small>{document.mimeType}</small>
                        </div>
                      </div>
                    </td>

                    <td>{formatFileSize(document.fileSize)}</td>

                    <td>{document.pageCount ?? "—"}</td>

                    <td>{document._count.chunks}</td>

                    <td>
                      <span
                        className={`documents-status status-${document.status.toLowerCase()}`}
                      >
                        <span />
                        {getStatusLabel(document.status)}
                      </span>
                    </td>

                    <td>{formatDocumentDate(document.createdAt)}</td>

                    <td>
                      <div className="documents-action-group">
                        <button
                          className="documents-view-button"
                          onClick={() => void handleViewDetails(document)}
                          disabled={detailLoading}
                          title="View document details"
                        >
                          View
                        </button>

                        <button
                          className="documents-delete-button"
                          onClick={() => void handleDelete(document)}
                          disabled={deletingId === document.id}
                          title="Delete document"
                        >
                          {deletingId === document.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ========================================
          DOCUMENT DETAIL MODAL
      ======================================== */}

      {(detailLoading || selectedDocument || detailError) && (
        <div className="documents-modal-overlay" onClick={closeDocumentDetail}>
          <div
            className="documents-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="documents-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            {/* MODAL HEADER */}
            <div className="documents-modal-header">
              <div>
                <span className="documents-modal-eyebrow">
                  DOCUMENT PREVIEW
                </span>

                <h2 id="documents-detail-title">Document Details</h2>

                <p>Informasi dan konten hasil pemrosesan dokumen RAG.</p>
              </div>

              <button
                type="button"
                className="documents-modal-close"
                onClick={closeDocumentDetail}
                aria-label="Close document details"
              >
                ×
              </button>
            </div>

            {/* LOADING */}
            {detailLoading ? (
              <div className="documents-detail-loading">
                <div className="documents-loading-spinner" />

                <strong>Loading document details...</strong>

                <span>Sedang mengambil informasi dan chunks dokumen.</span>
              </div>
            ) : detailError ? (
              /* ERROR */
              <div className="documents-detail-error">
                <strong>Gagal memuat dokumen</strong>

                <p>{detailError}</p>

                <button type="button" onClick={closeDocumentDetail}>
                  Close
                </button>
              </div>
            ) : selectedDocument ? (
              /* DOCUMENT CONTENT */
              <div className="documents-detail-content">
                {/* FILE INFORMATION */}
                <div className="documents-detail-file">
                  <div className="documents-pdf-icon">PDF</div>

                  <div>
                    <strong>{selectedDocument.originalName}</strong>

                    <span>{selectedDocument.mimeType}</span>
                  </div>

                  <span
                    className={`documents-status status-${selectedDocument.status.toLowerCase()}`}
                  >
                    <span />
                    {getStatusLabel(selectedDocument.status)}
                  </span>
                </div>

                {/* DOCUMENT STATISTICS */}
                <div className="documents-detail-stats">
                  <div>
                    <span>File Size</span>

                    <strong>{formatFileSize(selectedDocument.fileSize)}</strong>
                  </div>

                  <div>
                    <span>Pages</span>

                    <strong>{selectedDocument.pageCount ?? "—"}</strong>
                  </div>

                  <div>
                    <span>Total Chunks</span>

                    <strong>{selectedDocument.totalChunks}</strong>
                  </div>

                  <div>
                    <span>Total Characters</span>

                    <strong>
                      {selectedDocument.totalCharacters.toLocaleString("id-ID")}
                    </strong>
                  </div>
                </div>

                {/* METADATA */}
                <div className="documents-detail-meta">
                  <div>
                    <span>Uploaded</span>

                    <strong>
                      {formatDocumentDate(selectedDocument.createdAt)}
                    </strong>
                  </div>

                  <div>
                    <span>Last Updated</span>

                    <strong>
                      {formatDocumentDate(selectedDocument.updatedAt)}
                    </strong>
                  </div>
                </div>

                {selectedDocument.errorMessage && (
                  <div className="documents-detail-error-message">
                    {selectedDocument.errorMessage}
                  </div>
                )}

                {/* CHUNKS HEADER */}
                <div className="documents-chunks-heading">
                  <div>
                    <h3>Extracted Text Chunks</h3>

                    <p>
                      Potongan teks yang digunakan sebagai knowledge base AI.
                    </p>
                  </div>

                  <span>{selectedDocument.chunks.length} chunks</span>
                </div>

                {/* CHUNKS LIST */}
                <div className="documents-chunks-list">
                  {selectedDocument.chunks.length === 0 ? (
                    <div className="documents-no-chunks">
                      Belum ada chunks untuk dokumen ini.
                    </div>
                  ) : (
                    selectedDocument.chunks.map((chunk) => (
                      <article className="documents-chunk-card" key={chunk.id}>
                        <div className="documents-chunk-header">
                          <strong>Chunk #{chunk.chunkIndex + 1}</strong>

                          <span>
                            {chunk.content.length.toLocaleString("id-ID")}{" "}
                            characters
                          </span>
                        </div>

                        <p>{chunk.content}</p>
                      </article>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export default Documents;
