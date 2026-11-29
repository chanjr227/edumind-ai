import api from "./api";

export type CourseLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type CourseStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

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
    email: string;
  };
}

export interface CoursePayload {
  title: string;
  description: string;
  thumbnail?: string;
  level: CourseLevel;
}

export interface CourseFilters {
  search?: string;
  status?: CourseStatus | "";
  level?: CourseLevel | "";
  page?: number;
  limit?: number;
  sortBy?: "title" | "createdAt" | "updatedAt";
  order?: "asc" | "desc";
}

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

export const courseService = {
  getAll: async (filters: CourseFilters = {}) => {
    const response = await api.get<CourseListResponse>("/courses", {
      params: filters,
    });

    return response.data;
  },

  getById: async (id: number) => {
    const response = await api.get<CourseResponse>(`/courses/${id}`);
    return response.data;
  },

  create: async (data: CoursePayload) => {
    const response = await api.post<CourseResponse>("/courses", data);
    return response.data;
  },

  update: async (id: number, data: Partial<CoursePayload>) => {
    const response = await api.put<CourseResponse>(`/courses/${id}`, data);
    return response.data;
  },

  delete: async (id: number) => {
    const response = await api.delete(`/courses/${id}`);
    return response.data;
  },

  publish: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/publish`);
    return response.data;
  },

  archive: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/archive`);
    return response.data;
  },

  restore: async (id: number) => {
    const response = await api.patch<CourseResponse>(`/courses/${id}/restore`);
    return response.data;
  },
};
