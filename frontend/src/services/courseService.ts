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
  // ------------------------------------
  // GET ALL COURSES
  // Course Management
  // ------------------------------------

  getAll: async (filters: CourseFilters = {}) => {
    const response = await api.get<CourseListResponse>("/courses", {
      params: filters,
    });

    return response.data;
  },

  // ------------------------------------
  // GET COURSE BY ID
  // Course Management
  // ------------------------------------

  getById: async (id: number) => {
    const response = await api.get<CourseResponse>(`/courses/${id}`);

    return response.data;
  },

  // ------------------------------------
  // CREATE COURSE
  // ------------------------------------

  create: async (data: CoursePayload) => {
    const response = await api.post<CourseResponse>("/courses", data);

    return response.data;
  },

  // ------------------------------------
  // UPDATE COURSE
  // ------------------------------------

  update: async (id: number, data: Partial<CoursePayload>) => {
    const response = await api.put<CourseResponse>(`/courses/${id}`, data);

    return response.data;
  },

  // ------------------------------------
  // DELETE COURSE
  // ------------------------------------

  delete: async (id: number) => {
    const response = await api.delete(`/courses/${id}`);

    return response.data;
  },

  // ------------------------------------
  // PUBLISH COURSE
  // ------------------------------------

  publish: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/publish`);

    return response.data;
  },

  // ------------------------------------
  // ARCHIVE COURSE
  // ------------------------------------

  archive: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/archive`);

    return response.data;
  },

  // ------------------------------------
  // RESTORE COURSE
  // ------------------------------------

  restore: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/restore`);

    return response.data;
  },

  // ====================================
  // EXPLORE COURSES
  // ====================================

  // GET PUBLISHED COURSES
  getExplore: async (filters: ExploreCourseFilters = {}) => {
    const response = await api.get<CourseListResponse>("/courses/explore", {
      params: filters,
    });

    return response.data;
  },

  // GET PUBLISHED COURSE DETAIL
  getExploreById: async (id: number) => {
    const response = await api.get<CourseResponse>(`/courses/explore/${id}`);

    return response.data;
  },
};
