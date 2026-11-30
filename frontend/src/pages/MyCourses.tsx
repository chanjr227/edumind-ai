import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { courseService, type Enrollment } from "../services/courseService";
import api from "../services/api";
import "../styles/MyCourses.css";

// ========================================
// LEARNING PROGRESS INTERFACES
// ========================================

interface LearningProgress {
  totalLessons: number;
  completedLessons: number;
  progressPercentage: number;
}

interface LearningResponse {
  success: boolean;
  data: {
    progress: LearningProgress;
  };
}

interface EnrolledCourse extends Enrollment {
  progress: LearningProgress;
}

// ========================================
// DEFAULT PROGRESS
// ========================================

const defaultProgress: LearningProgress = {
  totalLessons: 0,
  completedLessons: 0,
  progressPercentage: 0,
};

// ========================================
// MY COURSES COMPONENT
// ========================================

function MyCourses() {
  const navigate = useNavigate();

  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // ====================================
  // FETCH MY ENROLLED COURSES
  // ====================================

  const fetchMyCourses = useCallback(async () => {
    try {
      const response = await courseService.getMyEnrollments(1, 100);

      const enrolledCourses = await Promise.all(
        response.data.enrollments.map(async (enrollment) => {
          try {
            const learningResponse = await api.get<LearningResponse>(
              `/learning/courses/${enrollment.courseId}`,
            );

            return {
              ...enrollment,
              progress: learningResponse.data.data.progress,
            };
          } catch {
            return {
              ...enrollment,
              progress: defaultProgress,
            };
          }
        }),
      );

      setCourses(enrolledCourses);
      setError("");
    } catch (err: unknown) {
      const errorMessage =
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
          : "Failed to retrieve your enrolled courses.";

      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // ====================================
  // INITIAL DATA FETCH
  // ====================================

  useEffect(() => {
    let isMounted = true;

    const timer = setTimeout(() => {
      if (isMounted) {
        void fetchMyCourses();
      }
    }, 0);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [fetchMyCourses]);
  // ====================================
  // RETRY HANDLER
  // ====================================

  const handleRetry = () => {
    setIsLoading(true);
    setError("");
    fetchMyCourses();
  };

  // ====================================
  // CALCULATE SUMMARY
  // ====================================

  const totalCompletedLessons = courses.reduce(
    (total, course) => total + course.progress.completedLessons,
    0,
  );

  const averageProgress =
    courses.length > 0
      ? Math.round(
          courses.reduce(
            (total, course) => total + course.progress.progressPercentage,
            0,
          ) / courses.length,
        )
      : 0;

  // ====================================
  // RENDER
  // ====================================

  return (
    <div className="my-courses-page">
      {/* PAGE HEADER */}
      <div className="my-courses-header">
        <div>
          <span className="my-courses-eyebrow">MY LEARNING</span>
          <h1>My Courses</h1>
          <p>Continue your learning journey with EduMind AI.</p>
        </div>

        <button
          className="my-courses-explore-button"
          onClick={() => navigate("/explore")}
        >
          Explore Courses <span>→</span>
        </button>
      </div>

      {/* LOADING STATE */}
      {isLoading ? (
        <div className="my-courses-loading">
          <div className="my-courses-spinner" />
          <p>Loading your courses...</p>
        </div>
      ) : error ? (
        /* ERROR STATE */
        <div className="my-courses-error">
          <p>{error}</p>

          <button onClick={handleRetry}>Try Again</button>
        </div>
      ) : courses.length === 0 ? (
        /* EMPTY STATE */
        <div className="my-courses-empty">
          <div className="my-courses-empty-icon">▤</div>

          <h2>Your learning journey starts here</h2>

          <p>
            You haven't enrolled in any courses yet. Explore our courses and
            find something new to learn.
          </p>

          <button onClick={() => navigate("/explore")}>Browse Courses →</button>
        </div>
      ) : (
        <>
          {/* SUMMARY CARDS */}
          <div className="my-courses-summary">
            <div className="my-courses-summary-card">
              <span>Enrolled Courses</span>
              <strong>{courses.length}</strong>
            </div>

            <div className="my-courses-summary-card">
              <span>Completed Lessons</span>
              <strong>{totalCompletedLessons}</strong>
            </div>

            <div className="my-courses-summary-card">
              <span>Learning Progress</span>
              <strong>{averageProgress}%</strong>
            </div>
          </div>

          {/* COURSE SECTION HEADER */}
          <div className="my-courses-section-heading">
            <div>
              <h2>Your Learning</h2>
              <p>Courses you have enrolled in.</p>
            </div>

            <span>{courses.length} courses</span>
          </div>

          {/* COURSE GRID */}
          <div className="my-courses-grid">
            {courses.map((enrollment) => {
              const course = enrollment.course;
              const progress = enrollment.progress;

              const safeProgress = Math.min(
                100,
                Math.max(0, progress.progressPercentage),
              );

              return (
                <article className="my-course-card" key={enrollment.id}>
                  {/* COURSE THUMBNAIL */}
                  <div className="my-course-thumbnail">
                    {course.thumbnail ? (
                      <img src={course.thumbnail} alt={course.title} />
                    ) : (
                      <div className="my-course-thumbnail-placeholder">
                        <span>EDU</span>
                        <strong>EduMind AI</strong>
                      </div>
                    )}

                    <span className="my-course-level">{course.level}</span>
                  </div>

                  {/* COURSE CONTENT */}
                  <div className="my-course-content">
                    <span className="my-course-enrolled">
                      <span>●</span> ENROLLED
                    </span>

                    <h3>{course.title}</h3>

                    {/* PROGRESS INFO */}
                    <div className="my-course-progress-info">
                      <span>Course Progress</span>
                      <strong>{safeProgress}%</strong>
                    </div>

                    {/* PROGRESS BAR */}
                    <div className="my-course-progress-track">
                      <div
                        className="my-course-progress-fill"
                        style={{
                          width: `${safeProgress}%`,
                        }}
                      />
                    </div>

                    <p className="my-course-lesson-count">
                      {progress.completedLessons} of {progress.totalLessons}{" "}
                      lessons completed
                    </p>

                    {/* COURSE FOOTER */}
                    <div className="my-course-footer">
                      <span>
                        Enrolled{" "}
                        {new Date(enrollment.enrolledAt).toLocaleDateString(
                          "en-US",
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          },
                        )}
                      </span>

                      <button
                        onClick={() =>
                          navigate(`/learn/${enrollment.courseId}`)
                        }
                      >
                        Continue Learning <span>→</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default MyCourses;
