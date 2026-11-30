import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { courseService } from "../services/courseService";
import type { CurriculumCourse, CourseLesson } from "../services/courseService";

import "../styles/CourseDetail.css";

function CourseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [course, setCourse] = useState<CurriculumCourse | null>(null);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [expandedSections, setExpandedSections] = useState<number[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [error, setError] = useState("");
  const [enrollmentError, setEnrollmentError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // ========================================
  // FETCH COURSE CURRICULUM
  // ========================================

  useEffect(() => {
    let isMounted = true;

    const fetchCurriculum = async () => {
      if (!id || !Number.isInteger(Number(id)) || Number(id) <= 0) {
        setError("Invalid course ID.");
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setError("");

        const response = await courseService.getCurriculum(Number(id));

        if (isMounted) {
          const curriculum = response.data.course;

          setCourse(curriculum);
          setIsEnrolled(response.data.enrollment.isEnrolled);

          setExpandedSections(
            curriculum.sections.length > 0 ? [curriculum.sections[0].id] : [],
          );
        }
      } catch (err: unknown) {
        if (isMounted) {
          console.error("Failed to fetch curriculum:", err);
          setError("Course not found or failed to load curriculum.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchCurriculum();

    return () => {
      isMounted = false;
    };
  }, [id]);

  // ========================================
  // TOGGLE CURRICULUM SECTION
  // ========================================

  const toggleSection = (sectionId: number) => {
    setExpandedSections((previous) =>
      previous.includes(sectionId)
        ? previous.filter((item) => item !== sectionId)
        : [...previous, sectionId],
    );
  };

  // ========================================
  // ENROLL COURSE
  // ========================================

  const handleEnrollment = async () => {
    if (!id || isEnrolling) return;

    if (isEnrolled) {
      navigate(`/learn/${id}`);
      return;
    }

    try {
      setIsEnrolling(true);
      setEnrollmentError("");
      setSuccessMessage("");

      // Kirim enrollment ke backend
      const response = await courseService.enroll(Number(id));

      // Ambil ulang curriculum setelah enrollment berhasil
      const curriculumResponse = await courseService.getCurriculum(Number(id));

      // Perbarui course dan status enrollment
      setCourse(curriculumResponse.data.course);

      setIsEnrolled(curriculumResponse.data.enrollment.isEnrolled);

      setSuccessMessage(response.message || "Course enrollment successful!");
    } catch (err: unknown) {
      console.error("Course enrollment failed:", err);

      const error = err as {
        response?: {
          data?: {
            message?: string;
          };
        };
      };

      setEnrollmentError(
        error.response?.data?.message ||
          "Failed to enroll in this course. Please try again.",
      );
    } finally {
      setIsEnrolling(false);
    }
  };

  // ========================================
  // CURRICULUM STATISTICS
  // ========================================

  const curriculumStats = useMemo(() => {
    if (!course) {
      return {
        totalSections: 0,
        totalLessons: 0,
        totalDuration: 0,
        previewLessons: 0,
      };
    }

    const lessons = course.sections.flatMap((section) => section.lessons);

    return {
      totalSections: course.sections.length,
      totalLessons: lessons.length,
      totalDuration: lessons.reduce(
        (total, lesson) => total + (lesson.durationMinutes || 0),
        0,
      ),
      previewLessons: lessons.filter((lesson) => lesson.isPreview).length,
    };
  }, [course]);

  // ========================================
  // LOADING STATE
  // ========================================

  if (isLoading) {
    return (
      <div className="course-detail-loading">
        <div className="course-detail-spinner" />
        <p>Loading course curriculum...</p>
      </div>
    );
  }

  // ========================================
  // ERROR STATE
  // ========================================

  if (error || !course) {
    return (
      <div className="course-detail-error">
        <div className="course-detail-error-icon">!</div>

        <h2>Course Not Found</h2>

        <p>{error || "The requested course could not be found."}</p>

        <button onClick={() => navigate("/explore")}>
          Back to Explore Courses
        </button>
      </div>
    );
  }

  // ========================================
  // FORMAT DATE AND DURATION
  // ========================================

  const publishedDate = course.publishedAt
    ? new Date(course.publishedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Not available";

  const formatDuration = (minutes: number) => {
    if (minutes < 60) {
      return `${minutes} min`;
    }

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return remainingMinutes > 0
      ? `${hours} hr ${remainingMinutes} min`
      : `${hours} hr`;
  };

  // ========================================
  // LESSON ACCESS BADGE
  // ========================================

  const renderLessonAccess = (lesson: CourseLesson) => {
    if (lesson.isLocked) {
      return (
        <span className="curriculum-lesson-badge locked">
          <span>🔒</span> Locked
        </span>
      );
    }

    if (lesson.isPreview && !isEnrolled) {
      return <span className="curriculum-lesson-badge preview">Preview</span>;
    }

    return <span className="curriculum-lesson-badge available">Available</span>;
  };

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="course-detail-page">
      <button
        className="course-detail-back"
        onClick={() => navigate("/explore")}
      >
        <span>←</span>
        Back to Explore Courses
      </button>

      {/* COURSE HERO */}

      <section className="course-detail-hero">
        <div className="course-detail-information">
          <div className="course-detail-breadcrumb">
            <span>Explore</span>
            <span>/</span>
            <span>{course.level}</span>
          </div>

          <span className="course-detail-category">{course.level} COURSE</span>

          <h1>{course.title}</h1>

          <p className="course-detail-description">{course.description}</p>

          <div className="course-detail-instructor">
            <div className="instructor-avatar">
              {course.creator?.name?.charAt(0).toUpperCase() || "I"}
            </div>

            <div>
              <span>Created by</span>
              <strong>{course.creator?.name || "EduMind Instructor"}</strong>
            </div>
          </div>

          <div className="course-detail-meta">
            <div>
              <span>Level</span>
              <strong>{course.level}</strong>
            </div>

            <div>
              <span>Published</span>
              <strong>{publishedDate}</strong>
            </div>

            <div>
              <span>Status</span>
              <strong>{course.status}</strong>
            </div>
          </div>
        </div>

        <div className="course-detail-image-wrapper">
          {course.thumbnail ? (
            <img
              src={course.thumbnail}
              alt={course.title}
              className="course-detail-image"
            />
          ) : (
            <div className="course-detail-image-placeholder">
              <span>✦</span>
              <p>EduMind AI</p>
            </div>
          )}

          <div className="course-detail-image-overlay" />
        </div>
      </section>

      {/* COURSE CONTENT */}

      <section className="course-detail-content">
        <div className="course-detail-main">
          {/* ABOUT COURSE */}

          <div className="course-detail-section-heading">
            <span>ABOUT THIS COURSE</span>
            <h2>What you'll learn</h2>
          </div>

          <p className="course-detail-long-description">{course.description}</p>

          <div className="course-detail-learning-box">
            <div className="learning-box-icon">✧</div>

            <div>
              <h3>Start your learning journey</h3>

              <p>
                Explore the course materials and develop your skills through the
                EduMind AI learning platform.
              </p>
            </div>
          </div>

          {/* COURSE CURRICULUM */}

          <div className="course-curriculum">
            <div className="course-detail-section-heading">
              <span>COURSE CONTENT</span>
              <h2>Course Curriculum</h2>

              <p>Explore the sections and lessons included in this course.</p>
            </div>

            {/* CURRICULUM SUMMARY */}

            <div className="curriculum-summary">
              <div>
                <strong>{curriculumStats.totalSections}</strong>
                <span>Sections</span>
              </div>

              <div>
                <strong>{curriculumStats.totalLessons}</strong>
                <span>Lessons</span>
              </div>

              <div>
                <strong>{formatDuration(curriculumStats.totalDuration)}</strong>
                <span>Total duration</span>
              </div>
            </div>

            {/* CURRICULUM LIST */}

            {course.sections.length === 0 ? (
              <div className="curriculum-empty">
                <div>📚</div>

                <h3>No curriculum available yet</h3>

                <p>
                  The instructor has not added any sections or lessons to this
                  course.
                </p>
              </div>
            ) : (
              <div className="curriculum-list">
                {course.sections.map((section, index) => {
                  const isExpanded = expandedSections.includes(section.id);

                  return (
                    <div
                      className={`curriculum-section ${
                        isExpanded ? "expanded" : ""
                      }`}
                      key={section.id}
                    >
                      <button
                        type="button"
                        className="curriculum-section-header"
                        onClick={() => toggleSection(section.id)}
                        aria-expanded={isExpanded}
                      >
                        <div className="curriculum-section-number">
                          {String(index + 1).padStart(2, "0")}
                        </div>

                        <div className="curriculum-section-information">
                          <h3>{section.title}</h3>

                          <p>
                            {section.lessons.length}{" "}
                            {section.lessons.length === 1
                              ? "lesson"
                              : "lessons"}
                          </p>
                        </div>

                        <span className="curriculum-section-arrow">
                          {isExpanded ? "−" : "+"}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="curriculum-lessons">
                          {section.description && (
                            <p className="curriculum-section-description">
                              {section.description}
                            </p>
                          )}

                          {section.lessons.length === 0 ? (
                            <p className="curriculum-no-lessons">
                              No lessons in this section yet.
                            </p>
                          ) : (
                            section.lessons.map((lesson, lessonIndex) => (
                              <div
                                className="curriculum-lesson"
                                key={lesson.id}
                              >
                                <div className="curriculum-lesson-icon">
                                  {lesson.isLocked ? "🔒" : "▶"}
                                </div>

                                <div className="curriculum-lesson-information">
                                  <h4>
                                    {lessonIndex + 1}. {lesson.title}
                                  </h4>

                                  <span>
                                    {lesson.durationMinutes
                                      ? formatDuration(lesson.durationMinutes)
                                      : "Duration not specified"}
                                  </span>
                                </div>

                                {renderLessonAccess(lesson)}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* PREVIEW NOTE */}

            <div className="curriculum-preview-note">
              <span>ⓘ</span>

              {isEnrolled
                ? "You are enrolled. All published course lessons are available to you."
                : `${curriculumStats.previewLessons} preview lesson(s) available. Enroll to access the remaining materials.`}
            </div>
          </div>
        </div>

        {/* SIDEBAR */}

        <aside className="course-detail-sidebar">
          <div className="course-detail-sidebar-card">
            <span className="sidebar-card-label">COURSE OVERVIEW</span>

            <h3>{course.title}</h3>

            <div className="sidebar-info-row">
              <span>Course level</span>
              <strong>{course.level}</strong>
            </div>

            <div className="sidebar-info-row">
              <span>Instructor</span>
              <strong>{course.creator?.name || "Instructor"}</strong>
            </div>

            <div className="sidebar-info-row">
              <span>Sections</span>
              <strong>{curriculumStats.totalSections}</strong>
            </div>

            <div className="sidebar-info-row">
              <span>Total lessons</span>
              <strong>{curriculumStats.totalLessons}</strong>
            </div>

            <div className="sidebar-info-row">
              <span>Duration</span>
              <strong>{formatDuration(curriculumStats.totalDuration)}</strong>
            </div>

            <div className="sidebar-info-row">
              <span>Published date</span>
              <strong>{publishedDate}</strong>
            </div>

            <div className="sidebar-info-row">
              <span>Enrollment</span>

              <strong className={isEnrolled ? "enrolled-status" : ""}>
                {isEnrolled ? "Enrolled" : "Not enrolled"}
              </strong>
            </div>

            {/* SUCCESS MESSAGE */}

            {successMessage && (
              <div className="enrollment-success">{successMessage}</div>
            )}

            {/* ERROR MESSAGE */}

            {enrollmentError && (
              <p className="enrollment-error">{enrollmentError}</p>
            )}

            {/* ENROLL BUTTON */}

            <button
              className="course-detail-start-button"
              onClick={handleEnrollment}
              disabled={isEnrolling}
            >
              {isEnrolling
                ? "Enrolling..."
                : isEnrolled
                  ? "Continue Learning"
                  : "Enroll in Course"}

              <span>{isEnrolling ? "..." : "→"}</span>
            </button>

            <p className="sidebar-card-note">
              {isEnrolled
                ? "Continue your learning journey with EduMind AI."
                : "Enroll in this course to unlock all learning materials."}
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}

export default CourseDetail;
