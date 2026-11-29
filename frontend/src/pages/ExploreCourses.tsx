import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import {
  courseService,
  type Course,
  type CourseLevel,
} from "../services/courseService";

import "../styles/ExploreCourses.css";

function ExploreCourses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState<CourseLevel | "">("");
  const [page, setPage] = useState(1);

  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCourses = useCallback(async () => {
    return courseService.getExplore({
      search,
      level,
      page,
      limit: 9,
      sortBy: "publishedAt",
      order: "desc",
    });
  }, [search, level, page]);

  useEffect(() => {
    let cancelled = false;

    fetchCourses()
      .then((response) => {
        if (cancelled) return;

        setCourses(response.data.courses);
        setTotal(response.data.total);
        setTotalPages(response.data.totalPages);
        setError("");
      })
      .catch(() => {
        if (cancelled) return;

        setError("Failed to load courses. Please try again.");
        setCourses([]);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchCourses]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleLevelChange = (value: CourseLevel | "") => {
    setLevel(value);
    setPage(1);
  };

  const handleReset = () => {
    setSearchInput("");
    setSearch("");
    setLevel("");
    setPage(1);
  };

  const formatLevel = (value: CourseLevel) => {
    return value.charAt(0) + value.slice(1).toLowerCase();
  };

  return (
    <div className="explore-page">
      <section className="explore-hero">
        <div className="explore-hero-content">
          <span className="explore-eyebrow">DISCOVER YOUR POTENTIAL</span>

          <h1>
            Explore new
            <span> knowledge.</span>
          </h1>

          <p>
            Discover courses, develop new skills, and take your learning journey
            to the next level.
          </p>
        </div>

        <div className="explore-hero-decoration">
          <div className="explore-orbit orbit-one" />
          <div className="explore-orbit orbit-two" />
          <div className="explore-decoration-icon">✦</div>
        </div>
      </section>

      <section className="explore-toolbar">
        <div className="explore-heading">
          <div>
            <span className="explore-section-label">LEARNING LIBRARY</span>
            <h2>Explore Courses</h2>
            <p>Find the right course for your learning goals.</p>
          </div>

          <div className="explore-total">
            <strong>{total}</strong>
            <span>Available courses</span>
          </div>
        </div>

        <form className="explore-filters" onSubmit={handleSearch}>
          <div className="explore-search">
            <span>⌕</span>

            <input
              type="search"
              placeholder="Search courses..."
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />

            <button type="submit">Search</button>
          </div>

          <select
            value={level}
            onChange={(event) =>
              handleLevelChange(event.target.value as CourseLevel | "")
            }
          >
            <option value="">All Levels</option>
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
          </select>

          <button
            type="button"
            className="explore-reset-button"
            onClick={handleReset}
          >
            Reset
          </button>
        </form>
      </section>

      {loading ? (
        <div className="explore-loading">
          <div className="explore-spinner" />
          <p>Discovering courses...</p>
        </div>
      ) : error ? (
        <div className="explore-empty">
          <span>!</span>
          <h3>Something went wrong</h3>
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>Try Again</button>
        </div>
      ) : courses.length === 0 ? (
        <div className="explore-empty">
          <span>⌕</span>
          <h3>No courses found</h3>
          <p>
            We couldn't find any courses matching your search. Try another
            keyword or filter.
          </p>
          <button onClick={handleReset}>Clear Filters</button>
        </div>
      ) : (
        <>
          <section className="explore-course-grid">
            {courses.map((course) => (
              <article className="explore-course-card" key={course.id}>
                <div className="explore-course-thumbnail">
                  {course.thumbnail ? (
                    <img src={course.thumbnail} alt={course.title} />
                  ) : (
                    <div className="explore-thumbnail-placeholder">
                      <span>EDU</span>
                      <strong>✦</strong>
                    </div>
                  )}

                  <span
                    className={`explore-level-badge ${course.level.toLowerCase()}`}
                  >
                    {formatLevel(course.level)}
                  </span>
                </div>

                <div className="explore-course-body">
                  <span className="explore-course-category">
                    {course.level === "BEGINNER"
                      ? "Getting Started"
                      : course.level === "INTERMEDIATE"
                        ? "Skill Development"
                        : "Advanced Learning"}
                  </span>

                  <h3>{course.title}</h3>

                  <p className="explore-course-description">
                    {course.description}
                  </p>

                  <div className="explore-course-instructor">
                    <div className="instructor-avatar">
                      {course.creator?.name?.charAt(0).toUpperCase() || "E"}
                    </div>

                    <div>
                      <span>Instructor</span>
                      <strong>
                        {course.creator?.name || "EduMind Instructor"}
                      </strong>
                    </div>
                  </div>

                  <div className="explore-course-footer">
                    <span>Published Course</span>

                    <Link to={`/explore/${course.id}`}>
                      View Details <span>→</span>
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </section>

          {totalPages > 1 && (
            <div className="explore-pagination">
              <button
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                ← Previous
              </button>

              <span>
                Page <strong>{page}</strong> of {totalPages}
              </span>

              <button
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default ExploreCourses;
