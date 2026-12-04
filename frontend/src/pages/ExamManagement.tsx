import { useEffect, useState, type FormEvent } from "react";
import { courseService, type Course } from "../services/courseService";
import {
  examService,
  type Exam,
  type ExamPayload,
  type ExamStatus,
  type QuestionType,
  type QuestionBankPreviewRow,
  type QuestionBankItem,
} from "../services/examService";
import { ragService, type RagDocument } from "../services/ragService";
import "../styles/Exam.css";

interface DraftQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  points: number;
}

const emptyQuestion = (): DraftQuestion => ({
  type: "MULTIPLE_CHOICE",
  prompt: "",
  options: ["", "", "", ""],
  correctAnswer: "",
  points: 1,
});

function ExamManagement() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [statusFilter, setStatusFilter] = useState<ExamStatus | "">("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [courseId, setCourseId] = useState("");
  const [duration, setDuration] = useState(60);
  const [passingScore, setPassingScore] = useState(70);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [questions, setQuestions] = useState<DraftQuestion[]>([emptyQuestion()]);
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<number[]>([]);
  const [generatedCount, setGeneratedCount] = useState(10);
  const [generatedType, setGeneratedType] = useState<
    "MIXED" | "MULTIPLE_CHOICE" | "TRUE_FALSE"
  >("MIXED");
  const [generatedTopic, setGeneratedTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [excelPreview, setExcelPreview] = useState<QuestionBankPreviewRow[]>([]);
  const [excelUploading, setExcelUploading] = useState(false);
  const [excelImporting, setExcelImporting] = useState(false);
  const [questionBank, setQuestionBank] = useState<QuestionBankItem[]>([]);

  const loadExams = async () => {
    try {
      setLoading(true);
      setExams(await examService.getAdminExams(statusFilter || undefined));
      setError("");
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal memuat daftar ujian."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExams();
  }, [statusFilter]);

  useEffect(() => {
    void courseService
      .getAll({ page: 1, limit: 100, sortBy: "title", order: "asc" })
      .then((response) => setCourses(response.data.courses))
      .catch(() => setCourses([]));
    void ragService
      .getDocuments()
      .then((items) => setDocuments(items.filter((item) => item.status === "READY")))
      .catch(() => setDocuments([]));
  }, []);

  useEffect(() => {
    if (!courseId) {
      setQuestionBank([]);
      return;
    }

    void examService
      .getQuestionBank(Number(courseId))
      .then((response) => {
        setQuestionBank(
          response.success && Array.isArray(response.data?.questions)
            ? response.data.questions
            : [],
        );
      })
      .catch(() => setQuestionBank([]));
  }, [courseId]);

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setCourseId("");
    setDuration(60);
    setPassingScore(70);
    setStartAt("");
    setEndAt("");
    setShuffleQuestions(false);
    setShuffleOptions(false);
    setQuestions([emptyQuestion()]);
    setExcelPreview([]);
  };

  const updateQuestion = (
    index: number,
    patch: Partial<DraftQuestion>,
  ) => {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    );
  };

  const generateQuestions = async () => {
    if (selectedDocumentIds.length === 0) {
      setError("Pilih minimal satu PDF.");
      return;
    }

    try {
      setGenerating(true);
      setError("");
      const response = await examService.generateFromPdfs({
        documentIds: selectedDocumentIds,
        questionCount: generatedCount,
        type: generatedType,
        topic: generatedTopic,
      });

      if (!response.success || !Array.isArray(response.data?.questions)) {
        throw new Error(response.message || "Gagal membuat soal dari PDF.");
      }

      setQuestions(
        response.data.questions.map((question) => ({
          type: question.type,
          prompt: question.prompt,
          options:
            question.type === "TRUE_FALSE"
              ? ["true", "false"]
              : Array.isArray(question.options) ? question.options : [],
          correctAnswer:
            "correctAnswer" in question
              ? question.correctAnswer || ""
              : "",
          points: question.points,
        })),
      );
      setMessage(
        `${response.data.questions.length} soal berhasil dibuat dari ${response.data.sourceDocuments?.length ?? selectedDocumentIds.length} PDF. Silakan tinjau sebelum disimpan.`,
      );
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal membuat soal dari PDF."));
    } finally {
      setGenerating(false);
    }
  };

  const handleExcelPreview = async (file: File) => {
    if (!courseId) {
      setError("Pilih kursus sebelum mengunggah Excel.");
      return;
    }

    try {
      setExcelUploading(true);
      setError("");
      const response = await examService.previewQuestionExcel(
        Number(courseId),
        file,
      );
      if (!response.success || !response.data) {
        throw new Error(response.message || "Gagal memvalidasi Excel.");
      }
      setExcelPreview(response.data.rows);
      setMessage(
        `Preview: ${response.data.validCount} valid, ${response.data.invalidCount} perlu diperbaiki.`,
      );
    } catch (err) {
      setExcelPreview([]);
      setError(examService.getErrorMessage(err, "Gagal memproses Excel."));
    } finally {
      setExcelUploading(false);
    }
  };

  const handleExcelImport = async () => {
    if (!courseId) {
      setError("Pilih kursus sebelum mengimpor soal.");
      return;
    }

    const validRows = excelPreview.filter((row) => row.valid);
    if (validRows.length === 0) {
      setError("Tidak ada soal valid untuk diimpor.");
      return;
    }
    if (
      !window.confirm(
        `Impor ${validRows.length} soal valid ke Question Bank? Baris tidak valid akan dilewati.`,
      )
    ) {
      return;
    }

    try {
      setExcelImporting(true);
      setError("");
      const response = await examService.importQuestionBank(
        Number(courseId),
        validRows,
      );
      if (!response.success) {
        throw new Error(response.message || "Gagal mengimpor soal.");
      }
      setMessage(response.message || "Soal berhasil diimpor.");

      setQuestions((current) => [
        ...current.filter(
          (question) =>
            question.prompt.trim() ||
            question.correctAnswer.trim() ||
            question.options.some((option) => option.trim()),
        ),
        ...validRows.map((row) => ({
          type: row.question.type,
          prompt: row.question.prompt,
          options:
            row.question.type === "TRUE_FALSE"
              ? ["true", "false"]
              : row.question.options ?? [],
          correctAnswer: row.question.correctAnswer,
          points: row.question.points,
        })),
      ]);
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal mengimpor Excel."));
    } finally {
      setExcelImporting(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!courseId) {
      setError("Pilih kursus untuk ujian.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload: ExamPayload = {
        courseId: Number(courseId),
        title: title.trim(),
        description: description.trim(),
        durationMinutes: duration,
        passingScore,
        startAt,
        endAt,
        shuffleQuestions,
        shuffleOptions,
        questions: questions.map((question) => ({
          ...question,
          prompt: question.prompt.trim(),
          correctAnswer:
            question.type === "TRUE_FALSE"
              ? question.correctAnswer.toLowerCase()
              : question.correctAnswer,
          options:
            question.type === "TRUE_FALSE"
              ? ["true", "false"]
              : question.options.map((option) => option.trim()),
        })),
      };

      const response = await examService.create(payload);
      if (!response.success) {
        throw new Error(response.message || "Gagal membuat ujian.");
      }

      setMessage("Ujian berhasil dibuat.");
      setModalOpen(false);
      resetForm();
      await loadExams();
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal membuat ujian."));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (exam: Exam) => {
    if (!window.confirm(`Publish ujian "${exam.title}"?`)) return;
    try {
      await examService.publish(exam.id);
      setMessage("Ujian berhasil dipublish.");
      await loadExams();
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal mempublish ujian."));
    }
  };

  const handleClose = async (exam: Exam) => {
    if (!window.confirm(`Tutup ujian "${exam.title}"?`)) return;
    try {
      await examService.close(exam.id);
      setMessage("Ujian berhasil ditutup.");
      await loadExams();
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal menutup ujian."));
    }
  };

  const handleDelete = async (exam: Exam) => {
    if (!window.confirm(`Hapus ujian "${exam.title}" beserta seluruh hasilnya?`))
      return;
    try {
      await examService.remove(exam.id);
      setMessage("Ujian berhasil dihapus.");
      await loadExams();
    } catch (err) {
      setError(examService.getErrorMessage(err, "Gagal menghapus ujian."));
    }
  };

  return (
    <div className="exam-page">
      <div className="exam-page-header">
        <div>
          <span className="exam-eyebrow">ASSESSMENT MANAGEMENT</span>
          <h1>Exam Management</h1>
          <p>Buat dan kelola ujian untuk siswa berdasarkan kursus.</p>
        </div>
        <button
          type="button"
          className="exam-primary-button"
          onClick={() => {
            resetForm();
            setModalOpen(true);
          }}
        >
          <span>+</span> Buat Ujian
        </button>
      </div>

      {message && <div className="exam-alert success">{message}</div>}
      {error && <div className="exam-alert error">{error}</div>}

      <div className="exam-toolbar">
        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as ExamStatus | "")
          }
        >
          <option value="">Semua Status</option>
          <option value="DRAFT">Draft</option>
          <option value="PUBLISHED">Published</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      <div className="exam-table-card">
        {loading ? (
          <div className="exam-empty">Memuat ujian...</div>
        ) : exams.length === 0 ? (
          <div className="exam-empty">Belum ada ujian.</div>
        ) : (
          <div className="exam-table-wrap">
            <table className="exam-table">
              <thead>
                <tr>
                  <th>Ujian</th>
                  <th>Kursus</th>
                  <th>Soal</th>
                  <th>Durasi</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {exams.map((exam) => (
                  <tr key={exam.id}>
                    <td>
                      <strong>{exam.title}</strong>
                      <small>{exam.description || "Tanpa deskripsi"}</small>
                    </td>
                    <td>{exam.course?.title || "-"}</td>
                    <td>{exam._count?.questions ?? 0}</td>
                    <td>{exam.durationMinutes} menit</td>
                    <td>
                      <span className={`exam-status ${exam.status.toLowerCase()}`}>
                        {exam.status}
                      </span>
                    </td>
                    <td>
                      <div className="exam-actions">
                        {exam.status === "DRAFT" && (
                          <button type="button" onClick={() => void handlePublish(exam)}>
                            Publish
                          </button>
                        )}
                        {exam.status === "PUBLISHED" && (
                          <button type="button" onClick={() => void handleClose(exam)}>
                            Tutup
                          </button>
                        )}
                        <button
                          type="button"
                          className="danger"
                          onClick={() => void handleDelete(exam)}
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="exam-modal-backdrop">
          <div className="exam-modal">
            <div className="exam-modal-header">
              <h2>Buat Ujian Baru</h2>
              <button type="button" onClick={() => setModalOpen(false)}>×</button>
            </div>

            <form className="exam-form" onSubmit={handleSubmit}>
              <div className="exam-form-grid">
                <label>
                  Judul
                  <input value={title} onChange={(event) => setTitle(event.target.value)} required />
                </label>
                <label>
                  Kursus
                  <select value={courseId} onChange={(event) => setCourseId(event.target.value)} required>
                    <option value="">Pilih kursus</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>{course.title}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Durasi (menit)
                  <input type="number" min="1" value={duration} onChange={(event) => setDuration(Number(event.target.value))} required />
                </label>
                <label>
                  Nilai Kelulusan
                  <input type="number" min="0" max="100" value={passingScore} onChange={(event) => setPassingScore(Number(event.target.value))} required />
                </label>
                <label>
                  Mulai
                  <input type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} />
                </label>
                <label>
                  Selesai
                  <input type="datetime-local" value={endAt} onChange={(event) => setEndAt(event.target.value)} />
                </label>
              </div>

              <label className="exam-description-field">
                Deskripsi
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} />
              </label>

              <div className="exam-check-grid">
                <label><input type="checkbox" checked={shuffleQuestions} onChange={(event) => setShuffleQuestions(event.target.checked)} /> Acak urutan soal</label>
                <label><input type="checkbox" checked={shuffleOptions} onChange={(event) => setShuffleOptions(event.target.checked)} /> Acak pilihan jawaban</label>
              </div>

              <div className="exam-question-editor">
                <div className="exam-excel-import">
                  <div className="exam-excel-heading">
                    <div>
                      <span className="exam-eyebrow">QUESTION BANK</span>
                      <h3>Import Soal dari Excel</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void examService.downloadQuestionTemplate()}
                    >
                      Unduh Template Excel
                    </button>
                  </div>

                  <label className="exam-excel-upload">
                    Pilih File Excel (.xlsx)
                    <input
                      type="file"
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      disabled={excelUploading}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleExcelPreview(file);
                        event.target.value = "";
                      }}
                    />
                  </label>

                  {excelUploading && (
                    <p className="exam-generator-note">Memvalidasi file Excel...</p>
                  )}

                  {excelPreview.length > 0 && (
                    <div className="exam-excel-preview">
                      <div className="exam-excel-preview-heading">
                        <strong>
                          Preview · {excelPreview.filter((row) => row.valid).length} valid ·{" "}
                          {excelPreview.filter((row) => !row.valid).length} tidak valid
                        </strong>
                      </div>
                      <div className="exam-excel-preview-list">
                        {excelPreview.map((row) => (
                          <div
                            key={row.rowNumber}
                            className={row.valid ? "valid" : "invalid"}
                          >
                            <div>
                              <strong>Baris {row.rowNumber}</strong>
                              <span>{row.question.prompt || "(Pertanyaan kosong)"}</span>
                            </div>
                            {!row.valid && (
                              <small>{row.errors.join(" ")}</small>
                            )}
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="exam-primary-button"
                        onClick={() => void handleExcelImport()}
                        disabled={
                          excelImporting ||
                          excelPreview.every((row) => !row.valid)
                        }
                      >
                        {excelImporting
                          ? "Mengimpor..."
                          : "Konfirmasi Import ke Question Bank"}
                      </button>
                    </div>
                  )}
                </div>

                <div className="exam-question-bank">
                  <div className="exam-question-bank-heading">
                    <div>
                      <span className="exam-eyebrow">QUESTION BANK</span>
                      <h3>Pilih Soal yang Sudah Disimpan</h3>
                    </div>
                    <strong>{questionBank.length} soal</strong>
                  </div>

                  {questionBank.length === 0 ? (
                    <p className="exam-generator-note">
                      Belum ada soal pada Question Bank untuk kursus ini.
                    </p>
                  ) : (
                    <div className="exam-question-bank-list">
                      {questionBank.map((item) => (
                        <div className="exam-question-bank-item" key={item.id}>
                          <div>
                            <strong>{item.prompt}</strong>
                            <span>
                              {item.type === "MULTIPLE_CHOICE"
                                ? "Pilihan Ganda"
                                : "Benar / Salah"}{" "}
                              · {item.points} poin · {item.difficulty} · {item.source}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((current) => [
                                ...current,
                                {
                                  type: item.type,
                                  prompt: item.prompt,
                                  options:
                                    item.type === "TRUE_FALSE"
                                      ? ["true", "false"]
                                      : item.options ?? [],
                                  correctAnswer: item.correctAnswer,
                                  points: item.points,
                                },
                              ])
                            }
                          >
                            Tambah ke Ujian
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="exam-ai-generator">
                  <div className="exam-ai-generator-heading">
                    <div>
                      <span className="exam-eyebrow">AI QUESTION GENERATOR</span>
                      <h3>Buat Soal dari PDF</h3>
                    </div>
                  </div>

                  <div className="exam-generator-grid">
                    <label>
                      Pilih PDF
                      <span className="exam-selected-pdf-count">
                        {selectedDocumentIds.length} PDF dipilih
                      </span>
                      <div className="exam-pdf-checkbox-list">
                        {documents.map((document) => (
                          <label key={document.id}>
                            <input
                              type="checkbox"
                              checked={selectedDocumentIds.includes(document.id)}
                              onChange={(event) => {
                                setSelectedDocumentIds((current) =>
                                  event.target.checked
                                    ? [...current, document.id]
                                    : current.filter((id) => id !== document.id),
                                );
                              }}
                            />
                            <span>{document.originalName}</span>
                          </label>
                        ))}
                      </div>
                    </label>
                    <label>
                      Jumlah soal
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={generatedCount}
                        onChange={(event) =>
                          setGeneratedCount(Number(event.target.value))
                        }
                      />
                    </label>
                    <label>
                      Tipe soal
                      <select
                        value={generatedType}
                        onChange={(event) =>
                          setGeneratedType(
                            event.target.value as
                              | "MIXED"
                              | "MULTIPLE_CHOICE"
                              | "TRUE_FALSE",
                          )
                        }
                      >
                        <option value="MIXED">Campuran</option>
                        <option value="MULTIPLE_CHOICE">Pilihan Ganda</option>
                        <option value="TRUE_FALSE">Benar / Salah</option>
                      </select>
                    </label>
                    <label>
                      Topik (opsional)
                      <input
                        value={generatedTopic}
                        onChange={(event) =>
                          setGeneratedTopic(event.target.value)
                        }
                        placeholder="Contoh: sensor dan aktuator"
                      />
                    </label>
                  </div>

                  {documents.length === 0 && (
                    <p className="exam-generator-note">
                      Belum ada PDF READY. Upload PDF pada menu Documents terlebih dahulu.
                    </p>
                  )}

                  <button
                    type="button"
                    className="exam-primary-button"
                    onClick={() => void generateQuestions()}
                    disabled={generating || documents.length === 0}
                  >
                    {generating ? "Membuat soal..." : "Buat Soal dengan AI"}
                  </button>
                </div>

                <div className="exam-question-heading">
                  <h3>Soal</h3>
                  <button type="button" onClick={() => setQuestions((current) => [...current, emptyQuestion()])}>+ Tambah Soal</button>
                </div>

                {questions.map((question, index) => (
                  <div className="exam-question-card" key={index}>
                    <div className="exam-question-card-header">
                      <strong>Soal {index + 1}</strong>
                      {questions.length > 1 && (
                        <button type="button" onClick={() => setQuestions((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Hapus</button>
                      )}
                    </div>
                    <label>
                      Tipe
                      <select
                        value={question.type}
                        onChange={(event) => updateQuestion(index, {
                          type: event.target.value as QuestionType,
                          options: event.target.value === "TRUE_FALSE" ? ["true", "false"] : ["", "", "", ""],
                          correctAnswer: "",
                        })}
                      >
                        <option value="MULTIPLE_CHOICE">Pilihan Ganda</option>
                        <option value="TRUE_FALSE">Benar / Salah</option>
                      </select>
                    </label>
                    <label>
                      Pertanyaan
                      <textarea value={question.prompt} onChange={(event) => updateQuestion(index, { prompt: event.target.value })} required />
                    </label>

                    {question.type === "MULTIPLE_CHOICE" ? (
                      <div className="exam-option-grid">
                        {question.options.map((option, optionIndex) => (
                          <label key={optionIndex}>
                            Pilihan {optionIndex + 1}
                            <input
                              value={option}
                              onChange={(event) => {
                                const next = [...question.options];
                                next[optionIndex] = event.target.value;
                                updateQuestion(index, { options: next });
                              }}
                              required
                            />
                          </label>
                        ))}
                        <label>
                          Jawaban Benar
                          <select value={question.correctAnswer} onChange={(event) => updateQuestion(index, { correctAnswer: event.target.value })} required>
                            <option value="">Pilih jawaban benar</option>
                            {question.options.map((option, optionIndex) => (
                              option.trim() && <option key={optionIndex} value={option}>{option}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : (
                      <label>
                        Jawaban Benar
                        <select value={question.correctAnswer} onChange={(event) => updateQuestion(index, { correctAnswer: event.target.value })} required>
                          <option value="">Pilih jawaban benar</option>
                          <option value="true">Benar</option>
                          <option value="false">Salah</option>
                        </select>
                      </label>
                    )}

                    <label>
                      Poin
                      <input type="number" min="1" value={question.points} onChange={(event) => updateQuestion(index, { points: Number(event.target.value) })} />
                    </label>
                  </div>
                ))}
              </div>

              <div className="exam-modal-footer">
                <button type="button" className="secondary" onClick={() => setModalOpen(false)} disabled={saving}>Batal</button>
                <button type="submit" className="exam-primary-button" disabled={saving}>{saving ? "Menyimpan..." : "Simpan Ujian"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ExamManagement;

