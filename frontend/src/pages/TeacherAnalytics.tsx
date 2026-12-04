import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, BookOpen, Sparkles, Users } from "lucide-react";
import {
  teacherAnalyticsService,
  type TeacherAnalyticsCourse,
  type TeacherAnalyticsReport,
  type TeacherStudentPerformance,
} from "../services/teacherAnalyticsService";
import "../styles/TeacherAnalytics.css";

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function TeacherAnalytics() {
  const [courses, setCourses] = useState<TeacherAnalyticsCourse[]>([]);
  const [report, setReport] = useState<TeacherAnalyticsReport | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState("");
  const [privacyNotice, setPrivacyNotice] = useState("");
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const loadCourseReport = useCallback(async (courseId: number) => {
    const request = ++requestId.current;
    setLoading(true);
    setReport(null);
    setError("");
    setAnalysis("");
    setPrivacyNotice("");

    try {
      const result = await teacherAnalyticsService.getReport(courseId);
      if (request === requestId.current) setReport(result);
    } catch (loadError) {
      if (request === requestId.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Gagal memuat data performa murid.",
        );
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, []);

  const loadCourses = useCallback(async () => {
    try {
      const result = await teacherAnalyticsService.getReport();
      setCourses(result.courses);

      const firstCourse = result.courses[0];
      if (firstCourse) {
        setSelectedCourseId(String(firstCourse.id));
        await loadCourseReport(firstCourse.id);
      } else {
        setReport(result);
        setLoading(false);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Gagal memuat daftar kursus.",
      );
      setLoading(false);
    }
  }, [loadCourseReport]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadCourses(), 0);
    return () => window.clearTimeout(timer);
  }, [loadCourses]);

  const handleCourseChange = (courseId: string) => {
    setSelectedCourseId(courseId);
    if (courseId) void loadCourseReport(Number(courseId));
  };

  const handleAnalyze = async () => {
    if (!selectedCourseId || analyzing) return;

    try {
      setAnalyzing(true);
      setError("");
      const result = await teacherAnalyticsService.analyzeCourse(
        Number(selectedCourseId),
      );
      setAnalysis(result.analysis);
      setPrivacyNotice(result.privacyNotice);
    } catch (analysisError) {
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "Gagal membuat analisis AI.",
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const summary = report?.summary;

  return (
    <div className="teacher-analytics-page">
      <header className="teacher-analytics-header">
        <div>
          <span className="teacher-analytics-eyebrow">RUANG GURU</span>
          <h1>Performa Murid</h1>
          <p>
            Pantau nilai, progres lesson, dan sinyal keterlibatan murid pada
            kursus Anda.
          </p>
        </div>
        <label className="teacher-course-select">
          Pilih kursus
          <select
            value={selectedCourseId}
            onChange={(event) => handleCourseChange(event.target.value)}
            disabled={courses.length === 0 || loading || analyzing}
          >
            {courses.length === 0 ? (
              <option value="">Belum ada kursus</option>
            ) : (
              courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))
            )}
          </select>
        </label>
      </header>

      {error && (
        <div className="teacher-analytics-alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="teacher-analytics-state">Memuat performa murid...</div>
      ) : !report?.selectedCourse ? (
        <div className="teacher-analytics-state">
          <h2>Belum ada kursus untuk dianalisis</h2>
          <p>Buat kursus dan murid yang terdaftar akan tampil di sini.</p>
        </div>
      ) : (
        <>
          <section className="teacher-analytics-stats">
            <article>
              <span><Users size={17} /> Murid terdaftar</span>
              <strong>{summary?.studentCount ?? 0}</strong>
              <small>{report.selectedCourse.title}</small>
            </article>
            <article>
              <span><Activity size={17} /> Rata-rata nilai ujian</span>
              <strong>
                {summary?.averageScore === null || summary?.averageScore === undefined
                  ? "—"
                  : `${summary.averageScore}%`}
              </strong>
              <small>{summary?.submittedExams ?? 0} ujian dikumpulkan</small>
            </article>
            <article>
              <span><BookOpen size={17} /> Rata-rata progres</span>
              <strong>{summary?.averageProgress ?? 0}%</strong>
              <small>lesson diselesaikan</small>
            </article>
            <article>
              <span><Activity size={17} /> Kelulusan ujian</span>
              <strong>
                {summary?.passRate === null || summary?.passRate === undefined
                  ? "—"
                  : `${summary.passRate}%`}
              </strong>
              <small>berdasarkan nilai batas tiap ujian</small>
            </article>
          </section>

          <section className="teacher-analytics-panel">
            <div className="teacher-analytics-section-heading">
              <div>
                <h2>Performa per murid</h2>
                <p>
                  Sinyal minat diambil dari lesson yang diakses atau
                  diselesaikan, bukan preferensi yang dinyatakan langsung.
                </p>
              </div>
              <button
                type="button"
                className="teacher-analysis-button"
                onClick={() => void handleAnalyze()}
                disabled={analyzing || !selectedCourseId}
              >
                <Sparkles size={16} />
                {analyzing ? "Menganalisis..." : "Analisis dengan AI"}
              </button>
            </div>

            {analysis && (
              <aside className="teacher-ai-analysis" aria-live="polite">
                <h3>Ringkasan AI untuk kelas</h3>
                <p>{analysis}</p>
                <small>{privacyNotice}</small>
              </aside>
            )}

            {report.students.length === 0 ? (
              <p className="teacher-analytics-empty">
                Belum ada murid yang terdaftar pada kursus ini.
              </p>
            ) : (
              <div className="teacher-student-table-wrap">
                <table className="teacher-student-table">
                  <thead>
                    <tr>
                      <th>Murid</th>
                      <th>Progres lesson</th>
                      <th>Rata-rata nilai</th>
                      <th>Ujian lulus</th>
                      <th>Aktivitas lesson terakhir</th>
                      <th>Rincian nilai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.students.map((student) => (
                      <StudentRow key={student.studentId} student={student} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="teacher-analytics-panel teacher-topic-panel">
            <div className="teacher-analytics-section-heading">
              <div>
                <h2>Topik yang paling sering diakses</h2>
                <p>
                  Sinyal keterlibatan kelas berdasarkan progres lesson yang
                  tercatat.
                </p>
              </div>
            </div>
            {summary?.lessonEngagement.length ? (
              <ul>
                {summary.lessonEngagement.slice(0, 6).map((topic) => (
                  <li key={`${topic.sectionTitle}-${topic.title}`}>
                    <span>
                      <strong>{topic.title}</strong>
                      <small>{topic.sectionTitle}</small>
                    </span>
                    <span>
                      {topic.learners} murid · {topic.completions} selesai
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="teacher-analytics-empty">
                Aktivitas lesson belum tersedia.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StudentRow({ student }: { student: TeacherStudentPerformance }) {
  return (
    <tr>
      <td>
        <strong>{student.name}</strong>
        <small>Terdaftar {formatDate(student.enrolledAt)}</small>
      </td>
      <td>
        <div className="teacher-progress-value">
          <div className="teacher-progress-track">
            <span style={{ width: `${student.lessonProgress}%` }} />
          </div>
          <strong>{student.lessonProgress}%</strong>
        </div>
        <small>
          {student.lessonsCompleted}/{student.totalLessons} lesson
        </small>
      </td>
      <td>
        {student.averageScore === null ? (
          <span className="teacher-no-grade">Belum ada nilai</span>
        ) : (
          <strong
            className={
              student.averageScore < 70 ? "teacher-grade-low" : "teacher-grade"
            }
          >
            {student.averageScore}%
          </strong>
        )}
      </td>
      <td>
        {student.passedExams}/{student.examsSubmitted}
      </td>
      <td className="teacher-activity-cell">
        {student.recentLessons.length ? (
          student.recentLessons.map((lesson) => (
            <span key={`${lesson.sectionTitle}-${lesson.title}`}>
              {lesson.title}
              {lesson.isCompleted ? " · selesai" : ""}
            </span>
          ))
        ) : (
          <small>Belum ada aktivitas</small>
        )}
      </td>
      <td>
        {student.examResults.length ? (
          <details className="teacher-exam-details">
            <summary>{student.examResults.length} ujian</summary>
            <ul>
              {student.examResults.map((result) => (
                <li key={result.examId}>
                  <span>{result.examTitle}</span>
                  <strong className={result.passed ? "teacher-grade" : "teacher-grade-low"}>
                    {result.score ?? "—"}%
                  </strong>
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <span className="teacher-no-grade">—</span>
        )}
      </td>
    </tr>
  );
}

export default TeacherAnalytics;
