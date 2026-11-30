import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "../styles/VerifyCertificate.css";

// ========================================
// CERTIFICATE INTERFACES
// ========================================

interface Certificate {
  id: number;
  certificateNumber: string;
  studentName: string;
  courseTitle: string;
  completedAt: string;
  issuedAt: string;
}

interface VerificationResponse {
  success: boolean;
  message: string;
  data?: {
    isValid: boolean;
    certificate?: Certificate;
  };
}

// ========================================
// VERIFY CERTIFICATE COMPONENT
// ========================================

export default function VerifyCertificate() {
  const navigate = useNavigate();

  const { certificateNumber } = useParams<{
    certificateNumber: string;
  }>();

  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [isValid, setIsValid] = useState(false);
  const [error, setError] = useState("");

  // ====================================
  // BACK NAVIGATION
  // ====================================

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/my-courses");
    }
  };

  // ====================================
  // VERIFY CERTIFICATE
  // ====================================

  useEffect(() => {
    const controller = new AbortController();

    const verify = async () => {
      try {
        setLoading(true);
        setError("");
        setCertificate(null);
        setIsValid(false);

        const response = await fetch(
          `http://localhost:5000/api/certificates/verify/${encodeURIComponent(
            certificateNumber || "",
          )}`,
          { signal: controller.signal },
        );

        const result: VerificationResponse = await response.json();

        if (!response.ok || !result.data?.isValid || !result.data.certificate) {
          setError(result.message || "Certificate could not be verified.");
          return;
        }

        setCertificate(result.data.certificate);
        setIsValid(true);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError("Unable to connect to certificate verification server.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void verify();

    return () => controller.abort();
  }, [certificateNumber]);

  // ====================================
  // DATE FORMATTER
  // ====================================

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

  // ====================================
  // PRINT / DOWNLOAD PDF
  // ====================================

  const handleDownloadPDF = () => {
    window.print();
  };

  // ====================================
  // BACK BUTTON JSX
  // ====================================

  const backButton = (
    <button
      type="button"
      className="verification-back-button"
      onClick={handleBack}
    >
      <span>←</span>
      Back
    </button>
  );

  // ====================================
  // LOADING STATE
  // ====================================

  if (loading) {
    return (
      <main className="verification-page">
        <div className="verification-container">
          {backButton}

          <div className="verification-state">
            <div className="verification-spinner" />
            <h2>Verifying Certificate</h2>
            <p>
              Please wait while we verify the authenticity of this certificate.
            </p>
          </div>
        </div>
      </main>
    );
  }

  // ====================================
  // INVALID CERTIFICATE
  // ====================================

  if (!isValid || !certificate) {
    return (
      <main className="verification-page">
        <div className="verification-container">
          {backButton}

          <section className="verification-state verification-invalid">
            <div className="verification-invalid-icon">!</div>

            <span className="verification-eyebrow">EDUMIND AI</span>

            <h1>Certificate Not Verified</h1>

            <p>
              {error || "This certificate is invalid or could not be found."}
            </p>

            <span className="verification-invalid-number">
              {certificateNumber}
            </span>
          </section>
        </div>
      </main>
    );
  }

  // ====================================
  // VALID CERTIFICATE
  // ====================================

  return (
    <main className="verification-page">
      <div className="verification-container">
        {/* BACK BUTTON */}
        {backButton}

        {/* PAGE HEADER */}
        <header className="verification-header">
          <div>
            <span className="verification-eyebrow">
              EDUMIND AI · AUTHENTICITY CHECK
            </span>

            <h1>Certificate Verification</h1>

            <p>Official verification of an EduMind AI learning achievement.</p>
          </div>

          <div className="verification-valid-badge">
            <span>✓</span>
            Verified
          </div>
        </header>

        {/* CERTIFICATE DOCUMENT */}
        <section className="official-certificate" id="official-certificate">
          <div className="certificate-inner-border">
            <div className="certificate-document-top">
              <div className="certificate-document-brand">
                <span className="certificate-brand-symbol">✦</span>
                <span>EDUMIND AI</span>
              </div>

              <span className="certificate-document-tag">
                OFFICIAL CERTIFICATE
              </span>
            </div>

            <div className="certificate-document-content">
              <div className="certificate-trophy">🏆</div>

              <span className="certificate-document-kicker">
                CERTIFICATE OF COMPLETION
              </span>

              <h2>Certificate of Achievement</h2>

              <p className="certificate-presented">
                This certificate is proudly presented to
              </p>

              <h3 className="certificate-student-name">
                {certificate.studentName}
              </h3>

              <div className="certificate-gold-divider">
                <span>✦</span>
              </div>

              <p className="certificate-completion-text">
                For successfully completing the course
              </p>

              <h3 className="certificate-course-name">
                {certificate.courseTitle}
              </h3>

              <p className="certificate-document-date">
                Completed on {formatDate(certificate.completedAt)}
              </p>
            </div>

            <div className="certificate-document-bottom">
              <div className="certificate-signature">
                <strong>EDUMIND AI</strong>
                <span>Learning Platform</span>
              </div>

              <div className="certificate-seal">
                <span>✓</span>
                <strong>VERIFIED</strong>
                <small>AUTHENTIC</small>
              </div>

              <div className="certificate-issue-date">
                <strong>{formatDate(certificate.issuedAt)}</strong>
                <span>Date of Issue</span>
              </div>
            </div>

            <div className="certificate-document-number">
              CERTIFICATE ID: {certificate.certificateNumber}
            </div>
          </div>
        </section>

        {/* VERIFICATION STATUS */}
        <section className="verification-status-card">
          <div className="verification-status-icon">✓</div>

          <div>
            <strong>This certificate is authentic</strong>
            <p>
              This achievement has been officially issued and verified by
              EduMind AI.
            </p>
          </div>

          <span className="verification-status-label">VALID</span>
        </section>

        {/* CERTIFICATE INFORMATION */}
        <section className="verification-information">
          <div className="verification-information-heading">
            <div>
              <span className="verification-eyebrow">CERTIFICATE RECORD</span>

              <h2>Certificate Information</h2>
            </div>

            <span className="verification-record-icon">▤</span>
          </div>

          <div className="verification-information-grid">
            <div className="verification-info-item">
              <span>Student Name</span>
              <strong>{certificate.studentName}</strong>
            </div>

            <div className="verification-info-item">
              <span>Course Title</span>
              <strong>{certificate.courseTitle}</strong>
            </div>

            <div className="verification-info-item">
              <span>Certificate Number</span>
              <strong className="verification-number">
                {certificate.certificateNumber}
              </strong>
            </div>

            <div className="verification-info-item">
              <span>Completed Date</span>
              <strong>{formatDate(certificate.completedAt)}</strong>
            </div>

            <div className="verification-info-item">
              <span>Issued Date</span>
              <strong>{formatDate(certificate.issuedAt)}</strong>
            </div>

            <div className="verification-info-item">
              <span>Issuing Organization</span>
              <strong>EduMind AI</strong>
            </div>
          </div>
        </section>

        {/* ACTION BUTTONS */}
        <div className="verification-actions">
          <button
            type="button"
            className="verification-download-button"
            onClick={handleDownloadPDF}
          >
            <span>↓</span>
            Download PDF
          </button>

          <button
            type="button"
            className="verification-print-button"
            onClick={handleDownloadPDF}
          >
            <span>▣</span>
            Print Certificate
          </button>
        </div>

        {/* FOOTER */}
        <footer className="verification-page-footer">
          <span>© 2026 EduMind AI</span>
          <span>Empowering smarter learning.</span>
        </footer>
      </div>
    </main>
  );
}
