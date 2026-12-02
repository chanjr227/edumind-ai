import api from "./api";

export type EvaluationRecord = Record<string, unknown>;

export interface EvaluationReportFile {
  filename: string;
  generatedAt?: string;
  lastModified?: string;
  totalQuestions?: number;
  matchedQuestions?: number;
  completed?: number | null;
  failed?: number | null;
  bestMethod?: string | null;
  selectionMetric?: string | null;
  [key: string]: unknown;
}

export interface EvaluationReport {
  metadata?: EvaluationRecord;
  configuration?: EvaluationRecord;
  summary?: EvaluationRecord;
  retrievalComparison?: EvaluationRecord;
  questions?: EvaluationRecord[];
  [key: string]: unknown;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

interface EvaluationReportDetail {
  filename: string;
  lastModified: string;
  report: EvaluationReport;
}

interface EvaluationReportsResponse {
  totalReports: number;
  reports: EvaluationReportFile[];
}

export const evaluationService = {
  async getReports(): Promise<EvaluationReportFile[]> {
    const response =
      await api.get<ApiResponse<EvaluationReportsResponse>>("/evaluations");

    return response.data.data.reports;
  },

  async getLatestReport(): Promise<EvaluationReportDetail> {
    const response = await api.get<ApiResponse<EvaluationReportDetail>>(
      "/evaluations/latest",
    );

    return response.data.data;
  },

  async getReportByFilename(filename: string): Promise<EvaluationReportDetail> {
    const response = await api.get<ApiResponse<EvaluationReportDetail>>(
      `/evaluations/${encodeURIComponent(filename)}`,
    );

    return response.data.data;
  },
};
