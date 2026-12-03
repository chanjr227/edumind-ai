import { useEffect, useState } from "react";
import { examService, type Exam, type ExamQuestion } from "../services/examService";
import "../styles/Exam.css";

function StudentExams() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [taking, setTaking] = useState(false);
  const [examTitle, setExamTitle] = useState("");
  const [examId, setExamId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [deadline, setDeadline] = useState("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [result, setResult] = useState<{
    score: number;
    passingScore: number;
    passed: boolean;
  } | null>(null);

  const setExamTakingState = (active: boolean, activeExamId?: number) => {
    if (active) {
      sessionStorage.setItem(
        "activeExamAttempt",
        activeExamId ? String(activeExamId) : "true",
      );
    } else {
      sessionStorage.removeItem("activeExamAttempt");
    }
    window.dispatchEvent(new Event("exam-taking-state"));
  };

  const loadExams = async () => {
    try {
      setLoading(true);
      setExams(await examService.getStudentExams());
      setError("");
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal memuat daftar ujian."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExams();
  }, []);

  useEffect(() => {
    const activeExamValue = sessionStorage.getItem("activeExamAttempt");
    if (activeExamValue === null || taking || loading) return;

    setExamTakingState(true);

    if (activeExamValue !== "true") {
      const activeExamId = Number(activeExamValue);
      if (!Number.isSafeInteger(activeExamId) || activeExamId <= 0) {
        setExamTakingState(false);
        return;
      }

      void (async () => {
        try {
          const response = await examService.start(activeExamId);
          if (!response?.exam || !Array.isArray(response.questions)) return;

          setExamId(activeExamId);
          setExamTitle(response.exam.title);
          setQuestions(response.questions);
          setDeadline(String(response.deadline || ""));
          setAnswers({});
          setTaking(true);
        } catch {
          setExamTakingState(false);
        }
      })();
    }
  }, [loading, taking]);

  useEffect(() => {
    if (!taking) return;

    window.history.pushState({ examLocked: true }, "");
    const handlePopState = () => {
      window.history.pushState({ examLocked: true }, "");
    };
    window.addEventListener("popstate", handlePopState);

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [taking]);

  useEffect(() => {
    if (!taking || !deadline) return;

    let autoSubmitted = false;
    let timer = 0;
    const updateRemainingTime = () => {
      const remaining = Math.max(
        0,
        Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000),
      );
      setRemainingSeconds(remaining);
      if (remaining === 0 && !autoSubmitted) {
        autoSubmitted = true;
        window.clearInterval(timer);
        void submitExam();
      }
    };

    updateRemainingTime();
    timer = window.setInterval(updateRemainingTime, 1000);

    return () => window.clearInterval(timer);
  }, [deadline, taking]);

  const startExam = async (exam: Exam) => {
    if (!window.confirm(`Mulai ujian "${exam.title}"? Waktu akan langsung berjalan.`))
      return;

    try {
      setError("");
      const response = await examService.start(exam.id);
      if (!response?.exam || !Array.isArray(response.questions)) {
        throw new Error("Data ujian tidak valid.");
      }
      setExamId(exam.id);
      setExamTitle(response.exam.title);
      setQuestions(response.questions);
      setDeadline(String(response.deadline || ""));
      setAnswers({});
      setResult(null);
      setTaking(true);
      setExamTakingState(true);
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal memulai ujian."));
    }
  };

  const submitExam = async () => {
    if (!examId) return;
    const unanswered = questions.filter((question) => !answers[question.id]);

    if (
      unanswered.length > 0 &&
      !window.confirm(
        `Masih ada ${unanswered.length} soal belum dijawab. Tetap kumpulkan?`,
      )
    ) {
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      const submitted = await examService.submit(
        examId,
        questions.map((question) => ({
          questionId: question.id,
          answer: answers[question.id] || "",
        })),
      );
      if (submitted) {
        setResult({
          score: submitted.score,
          passingScore: submitted.passingScore,
          passed: submitted.passed,
        });
      }
      setTaking(false);
      setExamTakingState(false);
      await loadExams();
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal mengumpulkan ujian."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="exam-page">
      {!taking ? (
        <>
          <div className="exam-page-header">
            <div>
              <span className="exam-eyebrow">ASSESSMENT</span>
              <h1>My Exams</h1>
              <p>Selesaikan ujian dari kursus yang kamu ikuti.</p>
            </div>
          </div>

          {error && <div className="exam-alert error">{error}</div>}
          {result && (
            <div className={`exam-alert ${result.passed ? "success" : "error"}`}>
              Nilai: <strong>{result.score}</strong> · Nilai kelulusan: {result.passingScore} ·{" "}
              {result.passed ? "LULUS" : "BELUM LULUS"}
            </div>
          )}

          <div className="student-exam-grid">
            {loading ? (
              <div className="exam-empty">Memuat ujian...</div>
            ) : exams.length === 0 ? (
              <div className="exam-empty">Belum ada ujian yang tersedia.</div>
            ) : (
              exams.map((exam) => {
                const attempt = exam.attempts?.[0];
                const submitted = attempt?.status === "SUBMITTED";
                return (
                  <div className="student-exam-card" key={exam.id}>
                    <span className="exam-status published">PUBLISHED</span>
                    <h2>{exam.title}</h2>
                    <p>{exam.description || exam.course?.title}</p>
                    <div className="student-exam-meta">
                      <span>{exam._count?.questions ?? 0} soal</span>
                      <span>{exam.durationMinutes} menit</span>
                      <span>Kelulusan {exam.passingScore}</span>
                    </div>
                    {submitted ? (
                      <div className="exam-submitted">
                        Sudah dikumpulkan · Nilai: <strong>{attempt?.score ?? 0}</strong>
                      </div>
                    ) : (
                      <button type="button" onClick={() => void startExam(exam)}>
                        Mulai Ujian
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div className="exam-taking">
          <div className="exam-taking-header">
            <div>
              <span className="exam-eyebrow">UJIAN BERLANGSUNG</span>
              <h1>{examTitle}</h1>
            </div>
            {deadline && (
              <div className="exam-deadline">
                Batas waktu
                <strong>{new Date(deadline).toLocaleTimeString("id-ID")}</strong>
                {remainingSeconds > 0 && (
                  <span>
                    {String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:
                    {String(remainingSeconds % 60).padStart(2, "0")} tersisa
                  </span>
                )}
              </div>
            )}
          </div>

          {error && <div className="exam-alert error">{error}</div>}

          <div className="exam-taking-content">
            {questions.map((question, index) => (
              <div className="student-question" key={question.id}>
                <div className="student-question-title">
                  <strong>{index + 1}. {question.prompt}</strong>
                  <span>{question.points} poin</span>
                </div>
                <div className="student-options">
                  {(question.options || []).map((option) => (
                    <label key={option}>
                      <input
                        type="radio"
                        name={`question-${question.id}`}
                        value={option}
                        checked={answers[question.id] === option}
                        onChange={() =>
                          setAnswers((current) => ({
                            ...current,
                            [question.id]: option,
                          }))
                        }
                      />
                      <span>{question.type === "TRUE_FALSE"
                        ? option === "true" ? "Benar" : "Salah"
                        : option}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="exam-submit-bar">
            <button type="button" className="exam-primary-button" onClick={() => void submitExam()} disabled={submitting}>
              {submitting ? "Mengumpulkan..." : "Kumpulkan Ujian"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default StudentExams;
