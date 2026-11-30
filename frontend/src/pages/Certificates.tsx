import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { jsPDF } from "jspdf";
import api from "../services/api";
import "../styles/Certificates.css";

// ========================================
// CERTIFICATE INTERFACES
// ========================================

interface Certificate {
  id: number;
  studentId: number;
  courseId: number;
  certificateNumber: string;
  studentName: string;
  courseTitle: string;
  completedAt: string;
  issuedAt: string;
}

interface CertificateResponse {
  success: boolean;
  message: string;
  data: {
    total: number;
    certificates: Certificate[];
  };
}

// ========================================
// CERTIFICATE COMPONENT
// ========================================

function Certificates() {
  const navigate = useNavigate();

  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [selectedCertificate, setSelectedCertificate] =
    useState<Certificate | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // ====================================
  // FETCH CERTIFICATES
  // ====================================

  const fetchCertificates = useCallback(async () => {
    try {
      const response = await api.get<CertificateResponse>(
        "/certificates/my-certificates",
      );

      setCertificates(response.data.data.certificates);
      setError("");
    } catch (err: unknown) {
      const message =
        err &&
        typeof err === "object" &&
        "response" in err &&
        err.response &&
        typeof err.response === "object" &&
        "data" in err.response &&
        err.response.data &&
        typeof err.response.data === "object" &&
        "message" in err.response.data &&
        typeof err.response.data.message === "string"
          ? err.response.data.message
          : "Failed to load your certificates.";

      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // ====================================
  // INITIAL FETCH
  // ====================================

  useEffect(() => {
    let isMounted = true;

    const timer = setTimeout(() => {
      if (isMounted) {
        void fetchCertificates();
      }
    }, 0);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [fetchCertificates]);

  // ====================================
  // DATE FORMATTER
  // ====================================

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  // ====================================
  // DOWNLOAD CERTIFICATE PDF
  // ====================================

  const handleDownloadCertificate = (certificate: Certificate) => {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Background
    doc.setFillColor(248, 245, 235);
    doc.rect(0, 0, pageWidth, pageHeight, "F");

    // Outer border
    doc.setDrawColor(181, 138, 56);
    doc.setLineWidth(1.5);
    doc.rect(10, 10, pageWidth - 20, pageHeight - 20);

    // Inner border
    doc.setLineWidth(0.4);
    doc.rect(14, 14, pageWidth - 28, pageHeight - 28);

    // Brand
    doc.setTextColor(36, 60, 96);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text("EDUMIND AI", pageWidth / 2, 35, {
      align: "center",
    });

    // Certificate label
    doc.setTextColor(146, 113, 46);
    doc.setFontSize(11);
    doc.text("CERTIFICATE OF COMPLETION", pageWidth / 2, 65, {
      align: "center",
    });

    // Student name
    doc.setTextColor(23, 36, 58);
    doc.setFont("times", "bold");
    doc.setFontSize(30);
    doc.text(certificate.studentName, pageWidth / 2, 88, {
      align: "center",
      maxWidth: pageWidth - 50,
    });

    // Description
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(100, 116, 139);
    doc.text("Has successfully completed the course", pageWidth / 2, 101, {
      align: "center",
    });

    // Course title
    doc.setFont("times", "bold");
    doc.setFontSize(21);
    doc.setTextColor(36, 60, 96);
    doc.text(certificate.courseTitle, pageWidth / 2, 117, {
      align: "center",
      maxWidth: pageWidth - 50,
    });

    // Completion date
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Completed on ${formatDate(certificate.completedAt)}`,
      pageWidth / 2,
      132,
      { align: "center" },
    );

    // Certificate number
    doc.setFontSize(9);
    doc.text(
      `Certificate Number: ${certificate.certificateNumber}`,
      pageWidth / 2,
      145,
      { align: "center" },
    );

    // Footer
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(36, 60, 96);
    doc.text("EDUMIND AI", 22, pageHeight - 22);

    doc.text("VERIFIED ACHIEVEMENT", pageWidth - 22, pageHeight - 22, {
      align: "right",
    });

    // Download
    const safeFileName = certificate.courseTitle
      .replace(/[^a-z0-9]/gi, "-")
      .replace(/-+/g, "-");

    doc.save(`EduMind-Certificate-${safeFileName}.pdf`);
  };

  // ====================================
  // VERIFY CERTIFICATE
  // ====================================

  const handleVerifyCertificate = (certificate: Certificate) => {
    navigate(
      `/verify-certificate/${encodeURIComponent(
        certificate.certificateNumber,
      )}`,
    );
  };

  // ====================================
  // RENDER
  // ====================================

  return (
    <div className="certificates-page">
      {/* HEADER */}
      <div className="certificates-header">
        <div>
          <span className="certificates-eyebrow">MY ACHIEVEMENTS</span>
          <h1>My Certificates</h1>
          <p>
            Your learning achievements and certificates earned through EduMind
            AI.
          </p>
        </div>

        <div className="certificates-header-icon">🏆</div>
      </div>

      {/* SUMMARY */}
      {!isLoading && !error && (
        <div className="certificates-summary">
          <div className="certificates-summary-icon">🏅</div>
          <div>
            <span>Total Certificates Earned</span>
            <strong>{certificates.length}</strong>
          </div>
        </div>
      )}

      {/* LOADING */}
      {isLoading ? (
        <div className="certificates-state">
          <div className="certificates-spinner" />
          <p>Loading your certificates...</p>
        </div>
      ) : error ? (
        /* ERROR */
        <div className="certificates-state certificates-error">
          <div className="certificates-state-icon">!</div>
          <h2>Unable to Load Certificates</h2>
          <p>{error}</p>

          <button
            onClick={() => {
              setIsLoading(true);
              void fetchCertificates();
            }}
          >
            Try Again
          </button>
        </div>
      ) : certificates.length === 0 ? (
        /* EMPTY STATE */
        <div className="certificates-empty">
          <div className="certificates-empty-icon">🎓</div>
          <h2>No Certificates Yet</h2>
          <p>
            Complete a course to earn your first certificate. Your achievements
            will appear here.
          </p>

          <button onClick={() => navigate("/my-courses")}>
            Explore My Courses <span>→</span>
          </button>
        </div>
      ) : (
        /* CERTIFICATE GALLERY */
        <div className="certificates-content">
          <div className="certificates-section-heading">
            <div>
              <h2>Your Achievements</h2>
              <p>Courses you have successfully completed.</p>
            </div>

            <span>{certificates.length} certificates</span>
          </div>

          <div className="certificates-grid">
            {certificates.map((certificate) => (
              <article className="certificate-card" key={certificate.id}>
                {/* CERTIFICATE PREVIEW */}
                <div className="certificate-preview">
                  <div className="certificate-preview-border">
                    <div className="certificate-brand">
                      <span className="certificate-brand-icon">✦</span>
                      <span>EDUMIND AI</span>
                    </div>

                    <div className="certificate-award-icon">🏆</div>

                    <span className="certificate-preview-label">
                      CERTIFICATE OF COMPLETION
                    </span>

                    <h3>{certificate.studentName}</h3>

                    <span className="certificate-preview-description">
                      Has successfully completed
                    </span>

                    <strong className="certificate-preview-course">
                      {certificate.courseTitle}
                    </strong>

                    <div className="certificate-preview-footer">
                      <span>EDUMIND AI</span>
                      <span>VERIFIED ACHIEVEMENT</span>
                    </div>
                  </div>
                </div>

                {/* DETAILS */}
                <div className="certificate-details">
                  <div className="certificate-status">
                    <span className="certificate-status-dot" />
                    CERTIFICATE EARNED
                  </div>

                  <h3>{certificate.courseTitle}</h3>

                  <div className="certificate-detail-row">
                    <span>Certificate Number</span>
                    <strong>{certificate.certificateNumber}</strong>
                  </div>

                  <div className="certificate-detail-row">
                    <span>Completed On</span>
                    <strong>{formatDate(certificate.completedAt)}</strong>
                  </div>

                  {/* ACTIONS */}
                  <div className="certificate-actions">
                    <button onClick={() => setSelectedCertificate(certificate)}>
                      <span>↗</span> View Details
                    </button>

                    <button
                      className="certificate-download-button"
                      onClick={() => handleDownloadCertificate(certificate)}
                    >
                      <span>↓</span> Download PDF
                    </button>

                    <button
                      onClick={() => handleVerifyCertificate(certificate)}
                    >
                      <span>✓</span> Verify Certificate
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* ====================================
          CERTIFICATE DETAIL MODAL
      ==================================== */}

      {selectedCertificate && (
        <div
          className="certificate-modal-overlay"
          onClick={() => setSelectedCertificate(null)}
        >
          <div
            className="certificate-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="certificate-modal-header">
              <div>
                <span className="certificates-eyebrow">
                  CERTIFICATE DETAILS
                </span>
                <h2>Certificate of Completion</h2>
              </div>

              <button
                className="certificate-modal-close"
                onClick={() => setSelectedCertificate(null)}
                aria-label="Close certificate details"
              >
                ×
              </button>
            </div>

            {/* FULL CERTIFICATE */}
            <div className="certificate-modal-preview">
              <div className="certificate-preview">
                <div className="certificate-preview-border">
                  <div className="certificate-brand">
                    <span className="certificate-brand-icon">✦</span>
                    <span>EDUMIND AI</span>
                  </div>

                  <div className="certificate-award-icon">🏆</div>

                  <span className="certificate-preview-label">
                    CERTIFICATE OF COMPLETION
                  </span>

                  <h3>{selectedCertificate.studentName}</h3>

                  <span className="certificate-preview-description">
                    Has successfully completed
                  </span>

                  <strong className="certificate-preview-course">
                    {selectedCertificate.courseTitle}
                  </strong>

                  <div className="certificate-preview-footer">
                    <span>EDUMIND AI</span>
                    <span>VERIFIED ACHIEVEMENT</span>
                  </div>
                </div>
              </div>
            </div>

            {/* MODAL INFORMATION */}
            <div className="certificate-modal-information">
              <div>
                <span>Certificate Number</span>
                <strong>{selectedCertificate.certificateNumber}</strong>
              </div>

              <div>
                <span>Completed On</span>
                <strong>{formatDate(selectedCertificate.completedAt)}</strong>
              </div>

              <div>
                <span>Issued On</span>
                <strong>{formatDate(selectedCertificate.issuedAt)}</strong>
              </div>
            </div>

            {/* MODAL ACTIONS */}
            <div className="certificate-modal-actions">
              <button
                className="certificate-download-button"
                onClick={() => handleDownloadCertificate(selectedCertificate)}
              >
                ↓ Download PDF
              </button>

              <button
                onClick={() => handleVerifyCertificate(selectedCertificate)}
              >
                ✓ Verify Certificate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Certificates;
