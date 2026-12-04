import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import LessonAIChat from "../components/LessonAIChat";
import api from "../services/api";
import { sanitizeLessonHtml } from "../utils/sanitizeLessonHtml";
import "../styles/LearningPlayer.css";

interface LessonProgress {
  id: number;
  isCompleted: boolean;
  completedAt: string | null;
  lastAccessedAt: string;
}

interface Lesson {
  id: number;
  sectionId: number;
  title: string;
  content: string | null;
  pdfUrl: string | null;
  videoUrl: string | null;
  durationMinutes: number | null;
  order: number;
  isPreview: boolean;
  isLocked: boolean;
  progress: LessonProgress | null;
}

interface Section {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  order: number;
  lessons: Lesson[];
}

interface CurriculumResponse {
  success: boolean;
  message: string;
  data: {
    course: {
      id: number;
      title: string;
      slug: string;
      description: string;
      thumbnail: string | null;
      level: string;
      status: string;
    };
    isEnrolled: boolean;
    progress: {
      totalLessons: number;
      completedLessons: number;
      progressPercentage: number;
    };
    sections: Section[];
  };
}

interface LessonContentResponse {
  success: boolean;
  message: string;
  data: {
    course: {
      id: number;
      title: string;
    };
    lesson: {
      id: number;
      sectionId: number;
      title: string;
      content: string | null;
      pdfUrl: string | null;
      videoUrl: string | null;
      durationMinutes: number | null;
      order: number;
      isPreview: boolean;
    };
    isEnrolled: boolean;
    progress: LessonProgress | null;
  };
}

interface CompleteLessonResponse {
  success: boolean;
  message: string;
  data: {
    progress: LessonProgress;
    courseCompletion: {
      totalLessons: number;
      completedLessons: number;
      progressPercentage: number;
      isCompleted: boolean;
    };
    certificateIssued: boolean;
    certificate: {
      certificateNumber: string;
    } | null;
  };
}

function LessonVideo({ videoUrl }: { videoUrl: string }) {
  const [protectedSource, setProtectedSource] = useState<string | null>(null);
  const [error, setError] = useState("");
  const isProtectedAsset = videoUrl.startsWith("/lessons/assets/");

  useEffect(() => {
    if (!isProtectedAsset) return;

    let active = true;
    let objectUrl = "";

    api
      .get<Blob>(videoUrl, { responseType: "blob" })
      .then((response) => {
        objectUrl = URL.createObjectURL(response.data);
        if (active) {
          setProtectedSource(objectUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      })
      .catch(() => {
        if (active) setError("Video lesson gagal dimuat.");
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isProtectedAsset, videoUrl]);

  const src = isProtectedAsset ? protectedSource : videoUrl;

  if (error) {
    return <p className="learning-media-error" role="alert">{error}</p>;
  }
  if (!src) return <p className="learning-media-loading">Memuat video...</p>;

  return (
    <video src={src} controls preload="metadata">
      Your browser does not support video playback.
    </video>
  );
}

function LearningPlayer() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();

  const [curriculum, setCurriculum] = useState<
    CurriculumResponse["data"] | null
  >(null);

  const [selectedLesson, setSelectedLesson] = useState<
    LessonContentResponse["data"]["lesson"] | null
  >(null);

  const [selectedProgress, setSelectedProgress] =
    useState<LessonProgress | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isLessonLoading, setIsLessonLoading] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // ========================================
  // OPEN LESSON
  // ========================================

  const openLesson = useCallback(async (lessonId: number) => {
    try {
      setIsLessonLoading(true);
      setError("");
      setMessage("");

      const response = await api.get<LessonContentResponse>(
        `/learning/lessons/${lessonId}`,
      );

      setSelectedLesson(response.data.data.lesson);
      setSelectedProgress(response.data.data.progress);
    } catch (err) {
      console.error("Open lesson error:", err);
      setError("Failed to load lesson content.");
    } finally {
      setIsLessonLoading(false);
    }
  }, []);

  // ========================================
  // FETCH COURSE CURRICULUM
  // ========================================

  const fetchCurriculum = useCallback(async () => {
    if (
      !courseId ||
      !Number.isInteger(Number(courseId)) ||
      Number(courseId) <= 0
    ) {
      setError("Invalid course ID.");
      setIsLoading(false);
      return;
    }

    try {
      const response = await api.get<CurriculumResponse>(
        `/learning/courses/${courseId}`,
      );

      const data = response.data.data;

      if (!data.isEnrolled) {
        setError("You are not enrolled in this course.");
        return;
      }

      setCurriculum(data);

      const allLessons = data.sections.flatMap((section) => section.lessons);

      // Pilih lesson pertama yang belum selesai.
      // Jika seluruh lesson selesai, pilih lesson pertama.
      const nextLesson =
        allLessons.find((lesson) => !lesson.progress?.isCompleted) ??
        allLessons[0];

      if (nextLesson) {
        await openLesson(nextLesson.id);
      }
    } catch (err) {
      console.error("Fetch curriculum error:", err);
      setError("Failed to load course curriculum.");
    } finally {
      setIsLoading(false);
    }
  }, [courseId, openLesson]);

  // ========================================
  // INITIAL FETCH
  // ========================================

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchCurriculum();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchCurriculum]);

  // ========================================
  // COMPLETE LESSON
  // ========================================

  const handleCompleteLesson = async () => {
    if (!selectedLesson || isCompleting) return;

    try {
      setIsCompleting(true);
      setError("");
      setMessage("");

      const response = await api.patch<CompleteLessonResponse>(
        `/learning/lessons/${selectedLesson.id}/complete`,
      );

      const result = response.data.data;

      setSelectedProgress(result.progress);

      // Perbarui progress course dari respons backend.
      setCurriculum((previous) => {
        if (!previous) return previous;

        return {
          ...previous,
          progress: result.courseCompletion,
          sections: previous.sections.map((section) => ({
            ...section,
            lessons: section.lessons.map((lesson) =>
              lesson.id === selectedLesson.id
                ? {
                    ...lesson,
                    progress: result.progress,
                  }
                : lesson,
            ),
          })),
        };
      });

      if (result.courseCompletion.isCompleted) {
        setMessage(
          result.certificateIssued
            ? `Congratulations! Course completed. Certificate: ${result.certificate?.certificateNumber ?? ""}`
            : "Congratulations! You have completed this course.",
        );
      } else {
        setMessage("Lesson completed successfully!");
      }

      // Buka lesson berikutnya yang belum selesai.
      const allLessons =
        curriculum?.sections.flatMap((section) => section.lessons) ?? [];

      const nextLesson = allLessons.find(
        (lesson) =>
          lesson.id !== selectedLesson.id && !lesson.progress?.isCompleted,
      );

      if (nextLesson) {
        await openLesson(nextLesson.id);
      }
    } catch (err) {
      console.error("Complete lesson error:", err);
      setError("Failed to complete lesson. Please try again.");
    } finally {
      setIsCompleting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!selectedLesson?.pdfUrl || isPdfLoading) return;

    try {
      setIsPdfLoading(true);
      setError("");

      const response = await api.get<Blob>(selectedLesson.pdfUrl, {
        responseType: "blob",
      });
      const objectUrl = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${selectedLesson.title}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (downloadError) {
      console.error("Download lesson PDF error:", downloadError);
      setError("PDF lesson gagal diunduh.");
    } finally {
      setIsPdfLoading(false);
    }
  };

  // ========================================
  // LOADING STATE
  // ========================================

  if (isLoading) {
    return (
      <div className="learning-loading">
        <div className="learning-spinner" />
        <p>Loading your learning environment...</p>
      </div>
    );
  }

  if (!curriculum) {
    return (
      <div className="learning-error">
        <h2>Unable to Open Course</h2>
        <p>{error || "Course information is unavailable."}</p>
        <button onClick={() => navigate("/my-courses")}>
          Back to My Courses
        </button>
      </div>
    );
  }

  const { course, progress, sections } = curriculum;

  const isCourseCompleted =
    progress.totalLessons > 0 &&
    progress.completedLessons === progress.totalLessons;

  const isLessonCompleted = selectedProgress?.isCompleted === true;

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="learning-player-page">
      {/* HEADER */}
      <header className="learning-header">
        <button
          className="learning-back-button"
          onClick={() => navigate("/my-courses")}
        >
          ← My Courses
        </button>

        <div className="learning-header-course">
          <span>NOW LEARNING</span>
          <h1>{course.title}</h1>
        </div>

        <div className="learning-header-progress">
          <strong>{progress.progressPercentage}%</strong>
          <span>Course Progress</span>
        </div>
      </header>

      {/* PROGRESS BAR */}
      <div className="learning-overall-progress">
        <div
          style={{
            width: `${progress.progressPercentage}%`,
          }}
        />
      </div>

      {/* MAIN CONTENT */}
      <div className="learning-layout">
        {/* CURRICULUM SIDEBAR */}
        <aside className="learning-sidebar">
          <div className="learning-sidebar-heading">
            <h2>Course Content</h2>
            <span>
              {progress.completedLessons}/{progress.totalLessons} completed
            </span>
          </div>

          {sections.map((section) => (
            <div className="learning-section" key={section.id}>
              <h3>{section.title}</h3>

              {section.lessons.map((lesson) => {
                const completed = lesson.progress?.isCompleted === true;

                const active = selectedLesson?.id === lesson.id;

                return (
                  <button
                    key={lesson.id}
                    className={`learning-lesson-item ${active ? "active" : ""}`}
                    disabled={lesson.isLocked}
                    onClick={() => void openLesson(lesson.id)}
                  >
                    <span className="learning-lesson-status">
                      {completed ? "✓" : "○"}
                    </span>

                    <span className="learning-lesson-title">
                      {lesson.title}
                      <small>{lesson.durationMinutes ?? 0} min</small>
                    </span>

                    {active && <span className="learning-active-indicator" />}
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        {/* LESSON CONTENT */}
        <main className="learning-main">
          {error && (
            <div className="learning-alert learning-alert-error">{error}</div>
          )}

          {message && (
            <div className="learning-alert learning-alert-success">
              {message}
            </div>
          )}

          {isLessonLoading ? (
            <div className="learning-content-loading">
              <div className="learning-spinner" />
              <p>Loading lesson...</p>
            </div>
          ) : selectedLesson ? (
            <>
              <div className="learning-lesson-heading">
                <span>LESSON {selectedLesson.order + 1}</span>
                <h2>{selectedLesson.title}</h2>
                <p>{selectedLesson.durationMinutes ?? 0} minutes</p>
              </div>

              {selectedLesson.videoUrl && (
                <div className="learning-video">
                  <LessonVideo
                    key={selectedLesson.videoUrl}
                    videoUrl={selectedLesson.videoUrl}
                  />
                </div>
              )}

              <article className="learning-material">
                <h3>Lesson Material</h3>

                {selectedLesson.content ? (
                  <div
                    className="learning-material-content"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeLessonHtml(selectedLesson.content),
                    }}
                  />
                ) : (
                  <p>No lesson material available yet.</p>
                )}
                {selectedLesson.pdfUrl && (
                  <button
                    type="button"
                    className="learning-pdf-button"
                    onClick={() => void handleDownloadPdf()}
                    disabled={isPdfLoading}
                  >
                    {isPdfLoading ? "Mengunduh PDF..." : "Unduh materi PDF"}
                  </button>
                )}
              </article>

              <LessonAIChat
                key={selectedLesson.id}
                lessonId={selectedLesson.id}
                lessonTitle={selectedLesson.title}
              />

              <div className="learning-lesson-actions">
                <div>
                  {isLessonCompleted ? (
                    <span className="learning-completed-label">
                      ✓ Lesson Completed
                    </span>
                  ) : (
                    <span className="learning-pending-label">
                      Not completed yet
                    </span>
                  )}
                </div>

                <button
                  className="learning-complete-button"
                  onClick={handleCompleteLesson}
                  disabled={isLessonCompleted || isCompleting}
                >
                  {isCompleting
                    ? "Saving..."
                    : isLessonCompleted
                      ? "Completed ✓"
                      : "Complete Lesson →"}
                </button>
              </div>

              {isCourseCompleted && (
                <div className="learning-course-complete">
                  <h3>Congratulations!</h3>
                  <p>You have completed all lessons in this course.</p>
                  <button onClick={() => navigate("/my-courses")}>
                    Back to My Courses
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="learning-empty-content">
              <h2>No Lessons Available</h2>
              <p>This course does not have any lessons yet.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default LearningPlayer;
