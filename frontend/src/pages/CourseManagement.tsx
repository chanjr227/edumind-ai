import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { courseService } from "../services/courseService";
import RichLessonEditor from "../components/RichLessonEditor";
import { sanitizeLessonHtml } from "../utils/sanitizeLessonHtml";
import type {
  Course,
  CourseLesson,
  CourseLevel,
  CoursePayload,
  CourseSection,
  CourseStatus,
  LessonPayload,
} from "../services/courseService";

import { useAuth } from "../hooks/useAuth";
import "../styles/CourseManagement.css";

const initialForm: CoursePayload = {
  title: "",
  description: "",
  thumbnail: "",
  level: "BEGINNER",
};

const initialLessonForm = {
  title: "",
  content: "",
  videoUrl: "",
  durationMinutes: "",
  isPreview: false,
  pdfFile: null as File | null,
  videoFile: null as File | null,
  removePdf: false,
  removeVideo: false,
};

type LessonFormState = typeof initialLessonForm;

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
};

const isUploadedLessonAsset = (url?: string | null) =>
  Boolean(url?.startsWith("/lessons/assets/"));

function CourseManagement() {
  const { user } = useAuth();

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CourseStatus | "">("");
  const [levelFilter, setLevelFilter] = useState<CourseLevel | "">("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [form, setForm] = useState<CoursePayload>(initialForm);

  const [curriculumCourse, setCurriculumCourse] = useState<Course | null>(null);
  const [sections, setSections] = useState<CourseSection[]>([]);
  const [curriculumLoading, setCurriculumLoading] = useState(false);
  const [curriculumSaving, setCurriculumSaving] = useState(false);
  const [curriculumError, setCurriculumError] = useState("");
  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionDescription, setSectionDescription] = useState("");
  const [lessonSectionId, setLessonSectionId] = useState<number | null>(null);
  const [editingLesson, setEditingLesson] = useState<CourseLesson | null>(null);
  const [lessonForm, setLessonForm] =
    useState<LessonFormState>(initialLessonForm);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const isTeacher = user?.role === "TEACHER";

  const canManage = ["SUPER_ADMIN", "ADMIN", "TEACHER"].includes(
    user?.role ?? "",
  );

  // Mengambil data kursus tanpa mengubah state.
  const fetchCourses = useCallback(async () => {
    const response = await courseService.getAll({
      search: search.trim() || undefined,
      status: statusFilter || undefined,
      level: levelFilter || undefined,
      page,
      limit: 10,
      sortBy: "createdAt",
      order: "desc",
    });

    return response;
  }, [search, statusFilter, levelFilter, page]);

  // Memuat ulang data ketika filter atau halaman berubah.
  useEffect(() => {
    let cancelled = false;

    fetchCourses()
      .then((response) => {
        if (cancelled) return;

        setCourses(response.data.courses);
        setTotal(response.data.total);
        setTotalPages(Math.max(response.data.totalPages, 1));
        setError("");
      })
      .catch((err: unknown) => {
        if (cancelled) return;

        setError(getErrorMessage(err, "Gagal mengambil data kursus."));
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

  // Memuat ulang data setelah aksi CRUD.
  const loadCourses = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetchCourses();

      setCourses(response.data.courses);
      setTotal(response.data.total);
      setTotalPages(Math.max(response.data.totalPages, 1));
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Gagal mengambil data kursus."));
    } finally {
      setLoading(false);
    }
  }, [fetchCourses]);

  // Menampilkan notifikasi.
  const showMessage = (text: string) => {
    setMessage(text);
    setError("");

    window.setTimeout(() => {
      setMessage("");
    }, 3500);
  };

  // Membuka modal pembuatan kursus.
  const openCreateModal = () => {
    setEditingCourse(null);
    setForm(initialForm);
    setModalOpen(true);
  };

  // Membuka modal edit kursus.
  const openEditModal = (course: Course) => {
    setEditingCourse(course);

    setForm({
      title: course.title,
      description: course.description,
      thumbnail: course.thumbnail || "",
      level: course.level,
    });

    setModalOpen(true);
  };

  // Menutup modal.
  const closeModal = () => {
    if (saving) return;

    setModalOpen(false);
    setEditingCourse(null);
    setForm(initialForm);
  };

  // Menyimpan kursus baru atau perubahan kursus.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");

      const payload: CoursePayload = {
        title: form.title.trim(),
        description: form.description.trim(),
        thumbnail: form.thumbnail?.trim() || "",
        level: form.level,
      };

      if (editingCourse) {
        await courseService.update(editingCourse.id, payload);

        showMessage("Kursus berhasil diperbarui.");
      } else {
        await courseService.create(payload);

        showMessage("Kursus berhasil dibuat.");
      }

      setModalOpen(false);
      setEditingCourse(null);
      setForm(initialForm);

      if (page !== 1) {
        setPage(1);
      } else {
        await loadCourses();
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Gagal menyimpan kursus."));
    } finally {
      setSaving(false);
    }
  };

  // Publish, archive, restore, dan delete.
  const handleAction = async (
    action: "publish" | "archive" | "restore" | "delete",
    course: Course,
  ) => {
    const actionLabels = {
      publish: "mempublikasikan",
      archive: "mengarsipkan",
      restore: "memulihkan",
      delete: "menghapus",
    };

    if (
      !window.confirm(
        `Apakah kamu yakin ingin ${actionLabels[action]} kursus "${course.title}"?`,
      )
    ) {
      return;
    }

    try {
      setError("");

      if (action === "publish") {
        await courseService.publish(course.id);
      } else if (action === "archive") {
        await courseService.archive(course.id);
      } else if (action === "restore") {
        await courseService.restore(course.id);
      } else {
        await courseService.delete(course.id);
      }

      showMessage(`Kursus berhasil ${actionLabels[action]}.`);

      await loadCourses();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Aksi gagal dilakukan."));
    }
  };

  // Memeriksa hak akses pengelolaan kursus.
  const canManageCourse = (course: Course) => {
    if (!isTeacher) return canManage;

    return course.createdById === user?.id;
  };

  // Mengubah status menjadi class CSS.
  const getStatusClass = (status: CourseStatus) => {
    return status.toLowerCase();
  };

  // Format tanggal.
  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // Mengubah pencarian dan mengembalikan halaman ke 1.
  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
    setLoading(true);
  };

  // Mengubah filter status.
  const handleStatusChange = (value: CourseStatus | "") => {
    setStatusFilter(value);
    setPage(1);
    setLoading(true);
  };

  // Mengubah filter level.
  const handleLevelChange = (value: CourseLevel | "") => {
    setLevelFilter(value);
    setPage(1);
    setLoading(true);
  };

  const openCurriculum = async (course: Course) => {
    setCurriculumCourse(course);
    setSections([]);
    setCurriculumLoading(true);
    setCurriculumError("");

    try {
      const response = await courseService.getSections(course.id);
      setSections(response.data.sections);
    } catch (err: unknown) {
      setCurriculumError(
        getErrorMessage(err, "Gagal mengambil kurikulum kursus."),
      );
    } finally {
      setCurriculumLoading(false);
    }
  };

  const closeCurriculum = () => {
    if (curriculumSaving) return;

    setCurriculumCourse(null);
    setSections([]);
    setLessonSectionId(null);
    setEditingLesson(null);
    setLessonForm(initialLessonForm);
    setCurriculumError("");
  };

  const handleCreateSection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!curriculumCourse) return;

    try {
      setCurriculumSaving(true);
      setCurriculumError("");
      const response = await courseService.createSection(curriculumCourse.id, {
        title: sectionTitle.trim(),
        description: sectionDescription.trim() || undefined,
      });
      setSections((current) =>
        [...current, response.data.section].sort((a, b) => a.order - b.order),
      );
      setSectionTitle("");
      setSectionDescription("");
    } catch (err: unknown) {
      setCurriculumError(getErrorMessage(err, "Gagal menambahkan section."));
    } finally {
      setCurriculumSaving(false);
    }
  };

  const openAddLesson = (sectionId: number) => {
    setLessonSectionId(sectionId);
    setEditingLesson(null);
    setLessonForm(initialLessonForm);
    setCurriculumError("");
  };

  const openEditLesson = (sectionId: number, lesson: CourseLesson) => {
    setLessonSectionId(sectionId);
    setEditingLesson(lesson);
    setLessonForm({
      title: lesson.title,
      content: lesson.content || "",
      videoUrl: isUploadedLessonAsset(lesson.videoUrl)
        ? ""
        : lesson.videoUrl || "",
      durationMinutes: lesson.durationMinutes?.toString() || "",
      isPreview: lesson.isPreview,
      pdfFile: null,
      videoFile: null,
      removePdf: false,
      removeVideo: false,
    });
    setCurriculumError("");
  };

  const closeLessonEditor = () => {
    if (curriculumSaving) return;

    setLessonSectionId(null);
    setEditingLesson(null);
    setLessonForm(initialLessonForm);
    setCurriculumError("");
  };

  const handleLessonSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (lessonSectionId === null) return;

    const payload: LessonPayload = {
      title: lessonForm.title.trim(),
      content: sanitizeLessonHtml(lessonForm.content).trim() || null,
      pdfUrl: lessonForm.removePdf ? null : editingLesson?.pdfUrl ?? null,
      videoUrl: lessonForm.removeVideo
        ? null
        : lessonForm.videoUrl.trim() ||
          (isUploadedLessonAsset(editingLesson?.videoUrl)
            ? editingLesson?.videoUrl
            : null),
      durationMinutes: lessonForm.durationMinutes
        ? Number(lessonForm.durationMinutes)
        : null,
      isPreview: lessonForm.isPreview,
    };

    try {
      setCurriculumSaving(true);
      setCurriculumError("");

      let savedLesson: CourseLesson;
      if (editingLesson) {
        const response = await courseService.updateLesson(
          editingLesson.id,
          payload,
          lessonForm.removePdf ? null : lessonForm.pdfFile,
          lessonForm.removeVideo ? null : lessonForm.videoFile,
        );
        savedLesson = response.data.lesson;
      } else {
        const response = await courseService.createLesson(
          lessonSectionId,
          payload,
          lessonForm.pdfFile,
          lessonForm.videoFile,
        );
        savedLesson = response.data.lesson;
      }

      setSections((current) =>
        current.map((section) =>
          section.id === lessonSectionId
            ? {
                ...section,
                lessons: [
                  ...section.lessons.filter(
                    (lesson) => lesson.id !== savedLesson.id,
                  ),
                  savedLesson,
                ].sort((a, b) => a.order - b.order),
              }
            : section,
        ),
      );
      setLessonSectionId(null);
      setEditingLesson(null);
      setLessonForm(initialLessonForm);
    } catch (err: unknown) {
      setCurriculumError(getErrorMessage(err, "Gagal menyimpan lesson."));
    } finally {
      setCurriculumSaving(false);
    }
  };

  const handleDeleteLesson = async (lesson: CourseLesson) => {
    if (!window.confirm(`Hapus lesson "${lesson.title}"?`)) return;

    try {
      setCurriculumSaving(true);
      setCurriculumError("");
      await courseService.deleteLesson(lesson.id);
      setSections((current) =>
        current.map((section) => ({
          ...section,
          lessons: section.lessons.filter((item) => item.id !== lesson.id),
        })),
      );
    } catch (err: unknown) {
      setCurriculumError(getErrorMessage(err, "Gagal menghapus lesson."));
    } finally {
      setCurriculumSaving(false);
    }
  };

  const handleReorderLesson = async (
    section: CourseSection,
    lessonIndex: number,
    direction: -1 | 1,
  ) => {
    const nextIndex = lessonIndex + direction;
    if (nextIndex < 0 || nextIndex >= section.lessons.length) return;

    const reordered = [...section.lessons];
    [reordered[lessonIndex], reordered[nextIndex]] = [
      reordered[nextIndex],
      reordered[lessonIndex],
    ];

    try {
      setCurriculumSaving(true);
      setCurriculumError("");
      const response = await courseService.reorderLessons(
        section.id,
        reordered.map((lesson) => lesson.id),
      );
      setSections((current) =>
        current.map((item) =>
          item.id === section.id
            ? { ...item, lessons: response.data.lessons }
            : item,
        ),
      );
    } catch (err: unknown) {
      setCurriculumError(getErrorMessage(err, "Gagal mengurutkan lesson."));
    } finally {
      setCurriculumSaving(false);
    }
  };

  return (
    <div className="course-management">
      <div className="course-page-header">
        <div>
          <span className="course-eyebrow">LEARNING MANAGEMENT</span>

          <h1>Course Management</h1>

          <p>Kelola, atur, dan publikasikan materi pembelajaran.</p>
        </div>

        {canManage && (
          <button className="course-primary-btn" onClick={openCreateModal}>
            <span>＋</span> Create Course
          </button>
        )}
      </div>

      {message && <div className="course-alert success">{message}</div>}

      {error && <div className="course-alert error">{error}</div>}

      <div className="course-stat-grid">
        <div className="course-stat-card">
          <span>Total Courses</span>
          <strong>{total}</strong>
          <small>Semua kursus dalam daftar</small>
        </div>

        <div className="course-stat-card">
          <span>Draft Courses</span>
          <strong>
            {courses.filter((course) => course.status === "DRAFT").length}
          </strong>
          <small>Belum dipublikasikan di halaman ini</small>
        </div>

        <div className="course-stat-card">
          <span>Published</span>
          <strong>
            {courses.filter((course) => course.status === "PUBLISHED").length}
          </strong>
          <small>Kursus yang telah diterbitkan di halaman ini</small>
        </div>

        <div className="course-stat-card">
          <span>Archived</span>
          <strong>
            {courses.filter((course) => course.status === "ARCHIVED").length}
          </strong>
          <small>Kursus yang diarsipkan di halaman ini</small>
        </div>
      </div>

      <div className="course-content-card">
        <div className="course-content-heading">
          <div>
            <h2>All Courses</h2>
            <p>Daftar kursus yang tersedia di sistem EduMind AI.</p>
          </div>

          <span className="course-total-label">{total} courses</span>
        </div>

        <div className="course-toolbar">
          <div className="course-search">
            <span>⌕</span>

            <input
              type="text"
              placeholder="Search courses..."
              value={search}
              onChange={(event) => handleSearchChange(event.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) =>
              handleStatusChange(event.target.value as CourseStatus | "")
            }
          >
            <option value="">All Status</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          <select
            value={levelFilter}
            onChange={(event) =>
              handleLevelChange(event.target.value as CourseLevel | "")
            }
          >
            <option value="">All Levels</option>
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
          </select>
        </div>

        {loading ? (
          <div className="course-loading">
            <div className="course-spinner" />
            <p>Memuat data kursus...</p>
          </div>
        ) : courses.length === 0 ? (
          <div className="course-empty">
            <div className="course-empty-icon">▤</div>

            <h3>Belum ada kursus</h3>

            <p>
              Tidak ditemukan kursus yang sesuai dengan pencarian atau filter.
            </p>

            {canManage && (
              <button className="course-primary-btn" onClick={openCreateModal}>
                Create Your First Course
              </button>
            )}
          </div>
        ) : (
          <div className="course-table-wrapper">
            <table className="course-table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Level</th>
                  <th>Status</th>
                  <th>Instructor</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {courses.map((course) => {
                  const allowed = canManageCourse(course);

                  return (
                    <tr key={course.id}>
                      <td>
                        <div className="course-name-cell">
                          <div className="course-thumbnail">
                            {course.thumbnail ? (
                              <img
                                src={course.thumbnail}
                                alt={course.title}
                                onError={(event) => {
                                  event.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <span>✦</span>
                            )}
                          </div>

                          <div className="course-name-info">
                            <strong>{course.title}</strong>
                            <small>{course.slug}</small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span
                          className={`course-level ${course.level.toLowerCase()}`}
                        >
                          {course.level}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`course-status ${getStatusClass(course.status)}`}
                        >
                          {course.status}
                        </span>
                      </td>

                      <td>
                        <div className="course-instructor">
                          <strong>{course.creator?.name || "Unknown"}</strong>

                          <small>{course.creator?.email || "-"}</small>
                        </div>
                      </td>

                      <td>{formatDate(course.createdAt)}</td>

                      <td>
                        <div className="course-actions">
                          {allowed && (
                            <>
                              <button
                                className="action-curriculum"
                                title="Manage course sections and lessons"
                                onClick={() => void openCurriculum(course)}
                              >
                                Curriculum
                              </button>

                              <button
                                className="action-edit"
                                title="Edit course"
                                onClick={() => openEditModal(course)}
                              >
                                Edit
                              </button>

                              {course.status === "DRAFT" && (
                                <button
                                  className="action-publish"
                                  title="Publish course"
                                  onClick={() =>
                                    handleAction("publish", course)
                                  }
                                >
                                  Publish
                                </button>
                              )}

                              {course.status === "PUBLISHED" && (
                                <button
                                  className="action-archive"
                                  title="Archive course"
                                  onClick={() =>
                                    handleAction("archive", course)
                                  }
                                >
                                  Archive
                                </button>
                              )}

                              {course.status === "ARCHIVED" && (
                                <button
                                  className="action-restore"
                                  title="Restore course"
                                  onClick={() =>
                                    handleAction("restore", course)
                                  }
                                >
                                  Restore
                                </button>
                              )}

                              <button
                                className="action-delete"
                                title="Delete course"
                                onClick={() => handleAction("delete", course)}
                              >
                                Delete
                              </button>
                            </>
                          )}

                          {!allowed && (
                            <span className="course-no-action">View only</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="course-pagination">
          <span>
            Page {page} of {totalPages}
          </span>

          <div>
            <button
              disabled={page <= 1 || loading}
              onClick={() => {
                setPage((current) => current - 1);
                setLoading(true);
              }}
            >
              Previous
            </button>

            <button
              disabled={page >= totalPages || loading}
              onClick={() => {
                setPage((current) => current + 1);
                setLoading(true);
              }}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="course-modal-overlay" onClick={closeModal}>
          <div
            className="course-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="course-modal-header">
              <div>
                <span>COURSE EDITOR</span>

                <h2>{editingCourse ? "Edit Course" : "Create New Course"}</h2>
              </div>

              <button onClick={closeModal} disabled={saving}>
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Course Title
                <input
                  type="text"
                  minLength={3}
                  maxLength={200}
                  placeholder="Example: Complete Node.js Advanced"
                  value={form.title}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      title: event.target.value,
                    })
                  }
                  required
                />
              </label>

              <label>
                Description
                <textarea
                  rows={5}
                  placeholder="Describe what students will learn..."
                  value={form.description}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      description: event.target.value,
                    })
                  }
                  required
                />
              </label>

              <label>
                Thumbnail URL <span className="optional-label">Optional</span>
                <input
                  type="url"
                  maxLength={500}
                  placeholder="https://example.com/thumbnail.jpg"
                  value={form.thumbnail || ""}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      thumbnail: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Course Level
                <select
                  value={form.level}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      level: event.target.value as CourseLevel,
                    })
                  }
                >
                  <option value="BEGINNER">Beginner</option>

                  <option value="INTERMEDIATE">Intermediate</option>

                  <option value="ADVANCED">Advanced</option>
                </select>
              </label>

              <div className="course-modal-footer">
                <button
                  type="button"
                  className="course-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="course-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingCourse
                      ? "Save Changes"
                      : "Create Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {curriculumCourse && (
        <div
          className="course-modal-overlay"
          onClick={closeCurriculum}
          role="presentation"
        >
          <div
            className="course-modal curriculum-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="curriculum-modal-title"
          >
            <div className="course-modal-header">
              <div>
                <span>COURSE CURRICULUM</span>
                <h2 id="curriculum-modal-title">{curriculumCourse.title}</h2>
              </div>
              <button
                type="button"
                onClick={closeCurriculum}
                disabled={curriculumSaving}
                aria-label="Close curriculum editor"
              >
                ×
              </button>
            </div>

            {curriculumError && (
              <div className="course-alert error">{curriculumError}</div>
            )}

            <form className="curriculum-section-form" onSubmit={handleCreateSection}>
              <h3>Add Section</h3>
              <label>
                Section title
                <input
                  type="text"
                  maxLength={200}
                  value={sectionTitle}
                  onChange={(event) => setSectionTitle(event.target.value)}
                  placeholder="Example: Getting Started"
                  required
                />
              </label>
              <label>
                Description <span className="optional-label">Optional</span>
                <textarea
                  rows={2}
                  value={sectionDescription}
                  onChange={(event) => setSectionDescription(event.target.value)}
                  placeholder="What this section covers"
                />
              </label>
              <button
                type="submit"
                className="course-primary-btn"
                disabled={curriculumSaving}
              >
                {curriculumSaving ? "Saving..." : "Add Section"}
              </button>
            </form>

            <div className="curriculum-section-list">
              <h3>Sections and Lessons</h3>
              {curriculumLoading ? (
                <div className="course-loading">
                  <div className="course-spinner" />
                  <p>Loading curriculum...</p>
                </div>
              ) : sections.length === 0 ? (
                <p className="curriculum-empty-message">
                  Belum ada section. Tambahkan section untuk mulai menyusun
                  materi kursus.
                </p>
              ) : (
                sections.map((section, sectionIndex) => (
                  <section className="curriculum-section-card" key={section.id}>
                    <div className="curriculum-section-card-heading">
                      <div>
                        <span>SECTION {sectionIndex + 1}</span>
                        <h4>{section.title}</h4>
                        {section.description && <p>{section.description}</p>}
                      </div>
                      <button
                        type="button"
                        className="course-secondary-btn"
                        onClick={() => openAddLesson(section.id)}
                        disabled={curriculumSaving}
                      >
                        + Add Lesson
                      </button>
                    </div>

                    {section.lessons.length === 0 ? (
                      <p className="curriculum-empty-message">
                        Belum ada lesson di section ini.
                      </p>
                    ) : (
                      <ol className="curriculum-editor-lessons">
                        {section.lessons.map((lesson, lessonIndex) => (
                          <li key={lesson.id}>
                            <span className="curriculum-editor-order">
                              {lessonIndex + 1}.
                            </span>
                            <div className="curriculum-editor-lesson-info">
                              <strong>{lesson.title}</strong>
                              <small>
                                {lesson.durationMinutes
                                  ? `${lesson.durationMinutes} min`
                                  : "Duration not specified"}
                                {lesson.isPreview ? " · Preview" : ""}
                              </small>
                            </div>
                            <div className="curriculum-editor-actions">
                              <button
                                type="button"
                                title="Move lesson up"
                                aria-label={`Move ${lesson.title} up`}
                                disabled={curriculumSaving || lessonIndex === 0}
                                onClick={() =>
                                  void handleReorderLesson(
                                    section,
                                    lessonIndex,
                                    -1,
                                  )
                                }
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                title="Move lesson down"
                                aria-label={`Move ${lesson.title} down`}
                                disabled={
                                  curriculumSaving ||
                                  lessonIndex === section.lessons.length - 1
                                }
                                onClick={() =>
                                  void handleReorderLesson(
                                    section,
                                    lessonIndex,
                                    1,
                                  )
                                }
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                className="action-edit"
                                onClick={() =>
                                  openEditLesson(section.id, lesson)
                                }
                                disabled={curriculumSaving}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="action-delete"
                                onClick={() => void handleDeleteLesson(lesson)}
                                disabled={curriculumSaving}
                              >
                                Delete
                              </button>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {lessonSectionId !== null && (
        <div
          className="course-modal-overlay lesson-editor-overlay"
          onClick={closeLessonEditor}
          role="presentation"
        >
          <div
            className="course-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="lesson-editor-title"
          >
            <div className="course-modal-header">
              <div>
                <span>LESSON EDITOR</span>
                <h2 id="lesson-editor-title">
                  {editingLesson ? "Edit Lesson" : "Add Lesson"}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeLessonEditor}
                disabled={curriculumSaving}
                aria-label="Close lesson editor"
              >
                ×
              </button>
            </div>

            {curriculumError && (
              <div className="course-alert error">{curriculumError}</div>
            )}

            <form onSubmit={handleLessonSubmit}>
              <label>
                Lesson title
                <input
                  type="text"
                  maxLength={200}
                  value={lessonForm.title}
                  onChange={(event) =>
                    setLessonForm({ ...lessonForm, title: event.target.value })
                  }
                  required
                />
              </label>
              <label>
                Artikel lesson
                <RichLessonEditor
                  value={lessonForm.content}
                  disabled={curriculumSaving}
                  onChange={(content) =>
                    setLessonForm((current) => ({ ...current, content }))
                  }
                />
              </label>
              <label className="lesson-asset-label">
                PDF materi <span className="optional-label">Opsional</span>
                {editingLesson?.pdfUrl && !lessonForm.removePdf && (
                  <small>
                    PDF sudah terlampir. Unggah file baru untuk menggantinya.
                  </small>
                )}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(event) =>
                    setLessonForm((current) => ({
                      ...current,
                      pdfFile: event.target.files?.[0] ?? null,
                      removePdf: false,
                    }))
                  }
                />
                <small>Maksimal 25 MB, format PDF.</small>
              </label>
              {editingLesson?.pdfUrl && (
                <label className="curriculum-preview-toggle">
                  <input
                    type="checkbox"
                    checked={lessonForm.removePdf}
                    onChange={(event) =>
                      setLessonForm((current) => ({
                        ...current,
                        removePdf: event.target.checked,
                        pdfFile: event.target.checked ? null : current.pdfFile,
                      }))
                    }
                  />
                  Hapus PDF yang terlampir
                </label>
              )}
              <label>
                URL video <span className="optional-label">Opsional</span>
                <input
                  type="url"
                  maxLength={500}
                  value={lessonForm.videoUrl}
                  onChange={(event) =>
                    setLessonForm({
                      ...lessonForm,
                      videoUrl: event.target.value,
                    })
                  }
                  placeholder="https://example.com/lesson-video"
                />
              </label>
              <label className="lesson-asset-label">
                Unggah video <span className="optional-label">Opsional</span>
                {editingLesson?.videoUrl &&
                  isUploadedLessonAsset(editingLesson.videoUrl) &&
                  !lessonForm.removeVideo && (
                    <small>
                      Video sudah terlampir. Unggah file baru untuk
                      menggantinya.
                    </small>
                  )}
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                  onChange={(event) =>
                    setLessonForm((current) => ({
                      ...current,
                      videoFile: event.target.files?.[0] ?? null,
                      removeVideo: false,
                    }))
                  }
                />
                <small>MP4, MOV, atau WebM; maksimal 200 MB.</small>
              </label>
              {isUploadedLessonAsset(editingLesson?.videoUrl) && (
                <label className="curriculum-preview-toggle">
                  <input
                    type="checkbox"
                    checked={lessonForm.removeVideo}
                    onChange={(event) =>
                      setLessonForm((current) => ({
                        ...current,
                        removeVideo: event.target.checked,
                        videoFile: event.target.checked
                          ? null
                          : current.videoFile,
                      }))
                    }
                  />
                  Hapus video yang terlampir
                </label>
              )}
              <label>
                Duration (minutes){" "}
                <span className="optional-label">Optional</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={lessonForm.durationMinutes}
                  onChange={(event) =>
                    setLessonForm({
                      ...lessonForm,
                      durationMinutes: event.target.value,
                    })
                  }
                />
              </label>
              <label className="curriculum-preview-toggle">
                <input
                  type="checkbox"
                  checked={lessonForm.isPreview}
                  onChange={(event) =>
                    setLessonForm({
                      ...lessonForm,
                      isPreview: event.target.checked,
                    })
                  }
                />
                Make this lesson available as a course preview
              </label>
              <div className="course-modal-footer">
                <button
                  type="button"
                  className="course-cancel-btn"
                  onClick={closeLessonEditor}
                  disabled={curriculumSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="course-primary-btn"
                  disabled={curriculumSaving}
                >
                  {curriculumSaving
                    ? "Saving..."
                    : editingLesson
                      ? "Save Lesson"
                      : "Add Lesson"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CourseManagement;
