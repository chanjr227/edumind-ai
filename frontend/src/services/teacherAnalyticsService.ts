import api from "./api";

export interface TeacherAnalyticsCourse {
  id: number;
  title: string;
  status: string;
  studentCount: number;
  lessonCount: number;
  examCount: number;
}

export interface StudentExamResult {
  examId: number;
  examTitle: string;
  score: number | null;
  passingScore: number;
  passed: boolean;
  submittedAt: string | null;
}

export interface StudentLessonActivity {
  title: string;
  sectionTitle: string;
  isCompleted: boolean;
  lastAccessedAt: string;
}

export interface TeacherStudentPerformance {
  studentId: number;
  name: string;
  enrolledAt: string;
  lessonsAccessed: number;
  lessonsCompleted: number;
  totalLessons: number;
  lessonProgress: number;
  examsSubmitted: number;
  averageScore: number | null;
  latestScore: number | null;
  passedExams: number;
  examResults: StudentExamResult[];
  recentLessons: StudentLessonActivity[];
}

export interface TeacherPerformanceSummary {
  studentCount: number;
  submittedExams: number;
  averageScore: number | null;
  passRate: number | null;
  averageProgress: number;
  lessonEngagement: Array<{
    title: string;
    sectionTitle: string;
    learners: number;
    completions: number;
  }>;
}

export interface TeacherAnalyticsReport {
  courses: TeacherAnalyticsCourse[];
  selectedCourse: { id: number; title: string; status: string } | null;
  students: TeacherStudentPerformance[];
  summary: TeacherPerformanceSummary | null;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

export const teacherAnalyticsService = {
  async getReport(courseId?: number): Promise<TeacherAnalyticsReport> {
    const response = await api.get<ApiResponse<TeacherAnalyticsReport>>(
      "/teacher-analytics",
      { params: courseId ? { courseId } : undefined },
    );
    const result = response.data;

    if (!result.success || !result.data) {
      throw new Error(result.message || "Gagal memuat performa murid.");
    }

    return result.data;
  },

  async analyzeCourse(courseId: number): Promise<{
    analysis: string;
    privacyNotice: string;
  }> {
    const response = await api.post<
      ApiResponse<{ analysis: string; privacyNotice: string }>
    >("/ai/teacher-analysis", { courseId });
    const result = response.data;

    if (!result.success || !result.data?.analysis) {
      throw new Error(result.message || "Gagal menganalisis performa murid.");
    }

    return result.data;
  },
};
