import api from "./api";

// ========================================
// COURSE TYPES
// ========================================

export type CourseLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export type CourseStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

// ========================================
// COURSE INTERFACE
// ========================================

export interface Course {
  id: number;
  title: string;
  slug: string;
  description: string;
  thumbnail: string | null;
  level: CourseLevel;
  status: CourseStatus;
  createdById: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;

  creator?: {
    id: number;
    name: string;
    email?: string;
  };
}

// ========================================
// CURRICULUM INTERFACES
// ========================================

export interface CourseLesson {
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
  createdAt: string;
  updatedAt: string;
}

export interface CourseSection {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  order: number;
  lessons: CourseLesson[];
  createdAt: string;
  updatedAt: string;
}

export interface CurriculumCourse extends Course {
  sections: CourseSection[];
}

export interface CourseCurriculumResponse {
  success: boolean;
  message: string;
  data: {
    course: CurriculumCourse;
    enrollment: {
      isEnrolled: boolean;
    };
  };
}

export interface SectionPayload {
  title: string;
  description?: string;
  order?: number;
}

export interface LessonPayload {
  title: string;
  content?: string | null;
  pdfUrl?: string | null;
  videoUrl?: string | null;
  durationMinutes?: number | null;
  isPreview?: boolean;
}

interface SectionsResponse {
  success: boolean;
  message: string;
  data: {
    total: number;
    sections: CourseSection[];
  };
}

interface LessonsResponse {
  success: boolean;
  message: string;
  data: {
    total: number;
    lessons: CourseLesson[];
  };
}

const createLessonFormData = (
  data: LessonPayload,
  pdfFile?: File | null,
  videoFile?: File | null,
) => {
  const formData = new FormData();

  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      formData.append(key, value === null ? "" : String(value));
    }
  }

  if (pdfFile) formData.append("pdf", pdfFile);
  if (videoFile) formData.append("video", videoFile);

  return formData;
};

// ========================================
// ENROLLMENT INTERFACES
// ========================================

export interface Enrollment {
  id: number;
  studentId: number;
  courseId: number;
  enrolledAt: string;
  course: {
    id: number;
    title: string;
    slug: string;
    level: CourseLevel;
    thumbnail: string | null;
  };
}

export interface EnrollmentResponse {
  success: boolean;
  message: string;
  data: {
    enrollment: Enrollment;
  };
}

export interface MyEnrollmentsResponse {
  success: boolean;
  message: string;
  data: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    enrollments: Enrollment[];
  };
}

// ========================================
// COURSE PAYLOAD
// ========================================

export interface CoursePayload {
  title: string;
  description: string;
  thumbnail?: string;
  level: CourseLevel;
}

// ========================================
// COURSE MANAGEMENT FILTERS
// ========================================

export interface CourseFilters {
  search?: string;
  status?: CourseStatus | "";
  level?: CourseLevel | "";
  page?: number;
  limit?: number;
  sortBy?: "title" | "createdAt" | "updatedAt";
  order?: "asc" | "desc";
}

// ========================================
// EXPLORE COURSE FILTERS
// ========================================

export interface ExploreCourseFilters {
  search?: string;
  level?: CourseLevel | "";
  page?: number;
  limit?: number;
  sortBy?: "title" | "publishedAt" | "createdAt";
  order?: "asc" | "desc";
}

// ========================================
// API RESPONSE INTERFACES
// ========================================

export interface CourseListResponse {
  success: boolean;
  message: string;
  data: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    courses: Course[];
  };
}

export interface CourseResponse {
  success: boolean;
  message: string;
  data: {
    course: Course;
  };
}

// ========================================
// COURSE SERVICE
// ========================================

export const courseService = {
  // ====================================
  // COURSE MANAGEMENT
  // ====================================

  // GET ALL COURSES
  getAll: async (filters: CourseFilters = {}) => {
    const response = await api.get<CourseListResponse>("/courses", {
      params: filters,
    });

    return response.data;
  },

  // GET COURSE BY ID
  getById: async (id: number) => {
    const response = await api.get<CourseResponse>(`/courses/${id}`);

    return response.data;
  },

  // CREATE COURSE
  create: async (data: CoursePayload) => {
    const response = await api.post<CourseResponse>("/courses", data);

    return response.data;
  },

  // UPDATE COURSE
  update: async (id: number, data: Partial<CoursePayload>) => {
    const response = await api.put<CourseResponse>(`/courses/${id}`, data);

    return response.data;
  },

  // DELETE COURSE
  delete: async (id: number) => {
    const response = await api.delete(`/courses/${id}`);

    return response.data;
  },

  // PUBLISH COURSE
  publish: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/publish`);

    return response.data;
  },

  // ARCHIVE COURSE
  archive: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/archive`);

    return response.data;
  },

  // RESTORE COURSE
  restore: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/restore`);

    return response.data;
  },

  // ====================================
  // EXPLORE COURSES
  // ====================================

  getExplore: async (filters: ExploreCourseFilters = {}) => {
    const response = await api.get<CourseListResponse>("/courses/explore", {
      params: filters,
    });

    return response.data;
  },

  getExploreById: async (id: number) => {
    const response = await api.get<CourseResponse>(`/courses/explore/${id}`);

    return response.data;
  },

  // ====================================
  // COURSE CURRICULUM
  // ====================================

  getCurriculum: async (id: number) => {
    const response = await api.get<CourseCurriculumResponse>(
      `/courses/${id}/curriculum`,
    );

    return response.data;
  },

  getSections: async (courseId: number) => {
    const response = await api.get<SectionsResponse>(
      `/sections/course/${courseId}`,
    );

    return response.data;
  },

  createSection: async (courseId: number, data: SectionPayload) => {
    const response = await api.post<{
      success: boolean;
      message: string;
      data: { section: CourseSection };
    }>(`/sections/course/${courseId}`, data);

    return response.data;
  },

  createLesson: async (
    sectionId: number,
    data: LessonPayload,
    pdfFile?: File | null,
    videoFile?: File | null,
  ) => {
    const response = await api.post<{
      success: boolean;
      message: string;
      data: { lesson: CourseLesson };
    }>(
      `/lessons/section/${sectionId}`,
      createLessonFormData(data, pdfFile, videoFile),
      { headers: { "Content-Type": "multipart/form-data" } },
    );

    return response.data;
  },

  updateLesson: async (
    lessonId: number,
    data: LessonPayload,
    pdfFile?: File | null,
    videoFile?: File | null,
  ) => {
    const response = await api.put<{
      success: boolean;
      message: string;
      data: { lesson: CourseLesson };
    }>(
      `/lessons/${lessonId}`,
      createLessonFormData(data, pdfFile, videoFile),
      { headers: { "Content-Type": "multipart/form-data" } },
    );

    return response.data;
  },

  deleteLesson: async (lessonId: number) => {
    const response = await api.delete(`/lessons/${lessonId}`);

    return response.data;
  },

  reorderLessons: async (sectionId: number, lessonIds: number[]) => {
    const response = await api.patch<LessonsResponse>(
      `/lessons/section/${sectionId}/reorder`,
      { lessonIds },
    );

    return response.data;
  },

  // ====================================
  // COURSE ENROLLMENT
  // ====================================

  // ENROLL TO COURSE
  enroll: async (courseId: number) => {
    const response = await api.post<EnrollmentResponse>(
      `/enrollments/${courseId}`,
    );

    return response.data;
  },

  // GET MY ENROLLMENTS
  getMyEnrollments: async (page: number = 1, limit: number = 10) => {
    const response = await api.get<MyEnrollmentsResponse>(
      "/enrollments/my-enrollments",
      {
        params: {
          page,
          limit,
        },
      },
    );

    return response.data;
  },
};
