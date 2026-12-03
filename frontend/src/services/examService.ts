import api from "./api";

export type ExamStatus = "DRAFT" | "PUBLISHED" | "CLOSED";
export type QuestionType = "MULTIPLE_CHOICE" | "TRUE_FALSE";

export interface ExamQuestion {
  id: number;
  type: QuestionType;
  prompt: string;
  options: string[] | null;
  correctAnswer?: string;
  points: number;
  order: number;
}

export interface ExamAttempt {
  id: number;
  status: "IN_PROGRESS" | "SUBMITTED";
  score: number | null;
  submittedAt: string | null;
}

export interface Exam {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  status: ExamStatus;
  durationMinutes: number;
  passingScore: number;
  startAt: string | null;
  endAt: string | null;
  course?: { id: number; title: string };
  questions?: Array<ExamQuestion | GeneratedExamQuestion>;
  attempts?: ExamAttempt[];
  _count?: { questions: number; attempts?: number };
}

export interface ExamPayload {
  courseId: number;
  title: string;
  description: string;
  durationMinutes: number;
  passingScore: number;
  startAt: string;
  endAt: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  questions: Array<{
    type: QuestionType;
    prompt: string;
    options: string[];
    correctAnswer: string;
    points: number;
  }>;
}

export interface GeneratedExamQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  points: number;
  difficulty: "mudah" | "sedang" | "sulit";
  order: number;
}

export interface ExamPdfSource {
  id: number;
  name: string;
}

interface ExamResponse {
  success: boolean;
  message?: string;
  data?: {
    exam?: Exam;
    exams?: Exam[];
    attempt?: ExamAttempt;
    deadline?: string;
    questions?: ExamQuestion[];
    score?: number;
    passingScore?: number;
    passed?: boolean;
    sourceDocuments?: ExamPdfSource[];
  };
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (
    error &&
    typeof error === "object" &&
    "response" in error &&
    error.response &&
    typeof error.response === "object" &&
    "data" in error.response
  ) {
    const data = error.response.data;
    if (
      data &&
      typeof data === "object" &&
      "message" in data &&
      typeof data.message === "string"
    ) {
      return data.message;
    }
  }
  return fallback;
};

export const examService = {
  async getAdminExams(status?: ExamStatus) {
    const response = await api.get<ExamResponse>("/exams/admin", {
      params: status ? { status } : undefined,
    });
    return response.data.data?.exams ?? [];
  },

  async getStudentExams() {
    const response = await api.get<ExamResponse>("/exams/student");
    return response.data.data?.exams ?? [];
  },

  async getDetail(examId: number) {
    const response = await api.get<ExamResponse>(`/exams/${examId}`);
    return response.data.data?.exam;
  },

  async create(payload: ExamPayload) {
    const response = await api.post<ExamResponse>("/exams", payload);
    return response.data;
  },

  async generateFromPdfs(payload: {
    documentIds: number[];
    questionCount: number;
    type: "MIXED" | "MULTIPLE_CHOICE" | "TRUE_FALSE";
    topic: string;
  }) {
    const response = await api.post<ExamResponse>(
      "/exams/generate-from-pdfs",
      payload,
    );
    return response.data;
  },

  async publish(examId: number) {
    const response = await api.patch<ExamResponse>(`/exams/${examId}/publish`);
    return response.data;
  },

  async close(examId: number) {
    const response = await api.patch<ExamResponse>(`/exams/${examId}/close`);
    return response.data;
  },

  async remove(examId: number) {
    const response = await api.delete<ExamResponse>(`/exams/${examId}`);
    return response.data;
  },

  async start(examId: number) {
    const response = await api.post<ExamResponse>(`/exams/${examId}/start`);
    return response.data.data;
  },

  async submit(examId: number, answers: Array<{ questionId: number; answer: string }>) {
    const response = await api.post<ExamResponse & {
      data: { score: number; passingScore: number; passed: boolean };
    }>(`/exams/${examId}/submit`, { answers });
    return response.data.data;
  },

  getErrorMessage,
};
