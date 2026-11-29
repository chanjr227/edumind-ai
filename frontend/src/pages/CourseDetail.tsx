import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { courseService } from "../services/courseService";
import type { Course } from "../services/courseService";

import "../styles/CourseDetail.css";

function CourseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    const fetchCourse = async () => {
      if (!id || !Number.isInteger(Number(id)) || Number(id) <= 0) {
        setError("Invalid course ID.");
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setError("");

        const response = await courseService.getExploreById(Number(id));

        if (isMounted) {
          setCourse(response.data.course);
        }
      } catch (err: unknown) {
        if (isMounted) {
          console.error("Failed to fetch course:", err);
          setError("Course not found or failed to load course details.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchCourse();

    return () => {
      isMounted = false;
    };
  }, [id]);

  if (isLoading) {
    return (
      <div className="course-detail-loading">
        <div className="course-detail-spinner" />
        <p>Loading course details...</p>
      </div>
    );
  }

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

  const publishedDate = course.publishedAt
    ? new Date(course.publishedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Not available";

  return (
    <div className="course-detail-page">
      <button
        className="course-detail-back"
        onClick={() => navigate("/explore")}
      >
        <span>←</span>
        Back to Explore Courses
      </button>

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

      <section className="course-detail-content">
        <div className="course-detail-main">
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
        </div>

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
              <span>Published date</span>
              <strong>{publishedDate}</strong>
            </div>

            <div className="sidebar-info-row">
              <span>Course status</span>
              <strong className="published-status">{course.status}</strong>
            </div>

            <button
              className="course-detail-start-button"
              onClick={() => {
                alert("Course enrollment will be available soon.");
              }}
            >
              Start Learning
              <span>→</span>
            </button>

            <p className="sidebar-card-note">
              Enrollment functionality will be added in the next step.
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}

export default CourseDetail;
