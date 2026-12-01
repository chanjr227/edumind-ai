import { useCallback, useEffect, useRef, useState } from "react";
import {
  ragService,
  formatFileSize,
  formatDocumentDate,
  type RagDocument,
} from "../services/ragService";
import "../styles/Documents.css";

function Documents() {
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    try {
      setError("");
      const data = await ragService.getDocuments();
      setDocuments(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal mengambil daftar dokumen.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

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
    const file = event.target.files?.[0];
    void handleUpload(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);

    const file = event.dataTransfer.files?.[0];
    void handleUpload(file);
  };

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

      setSuccess(`${document.originalName} berhasil dihapus.`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal menghapus dokumen.";

      setError(message);
    } finally {
      setDeletingId(null);
    }
  };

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

  return (
    <div className="documents-page">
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

      <section className="documents-upload-section">
        <div className="documents-section-heading">
          <div>
            <h2>Upload Learning Material</h2>
            <p>Tambahkan materi PDF ke knowledge base EduMind AI.</p>
          </div>

          <span className="documents-file-limit">PDF · Max 10 MB</span>
        </div>

        <div
          className={`documents-dropzone ${dragging ? "dragging" : ""} ${
            uploading ? "uploading" : ""
          }`}
          onDragOver={(event) => {
            event.preventDefault();
            if (!uploading) setDragging(true);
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
                  style={{ width: `${uploadProgress}%` }}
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
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="documents-empty">
                    <div className="documents-empty-icon">▤</div>
                    <strong>No documents yet</strong>
                    <span>Upload PDF pertama kamu untuk memulai.</span>
                  </td>
                </tr>
              ) : (
                documents.map((document) => (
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
                      <button
                        className="documents-delete-button"
                        onClick={() => void handleDelete(document)}
                        disabled={deletingId === document.id}
                        title="Delete document"
                      >
                        {deletingId === document.id ? "Deleting..." : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default Documents;
