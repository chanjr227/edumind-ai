import api from "./api";

// ========================================
// TYPES
// ========================================

export type RagDocumentStatus = "PROCESSING" | "READY" | "FAILED";

export interface RagDocument {
  id: number;
  userId: number;
  originalName: string;
  storedName: string;
  mimeType: string;
  fileSize: number;
  pageCount: number | null;
  status: RagDocumentStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    chunks: number;
  };
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface UploadDocumentResponse {
  document: RagDocument;
  totalChunks: number;
  totalCharacters: number;
  pageCount: number;
}

// ========================================
// RAG DOCUMENT SERVICE
// ========================================

export const ragService = {
  // Get all uploaded documents
  async getDocuments(): Promise<RagDocument[]> {
    const response =
      await api.get<ApiResponse<RagDocument[]>>("/rag/documents");

    if (!response.data.success) {
      throw new Error("Failed to fetch documents.");
    }

    return response.data.data;
  },

  // Upload PDF document
  async uploadDocument(
    file: File,
    onUploadProgress?: (percentage: number) => void,
  ): Promise<UploadDocumentResponse> {
    const formData = new FormData();
    formData.append("document", file);

    const response = await api.post<ApiResponse<UploadDocumentResponse>>(
      "/rag/upload",
      formData,
      {
        onUploadProgress: (event) => {
          if (event.total) {
            const percentage = Math.round((event.loaded * 100) / event.total);

            onUploadProgress?.(percentage);
          }
        },
      },
    );

    if (!response.data.success) {
      throw new Error("Failed to upload document.");
    }

    return response.data.data;
  },

  // Delete document
  async deleteDocument(id: number): Promise<void> {
    const response = await api.delete<ApiResponse<null>>(
      `/rag/documents/${id}`,
    );

    if (!response.data.success) {
      throw new Error("Failed to delete document.");
    }
  },
};

// ========================================
// HELPERS
// ========================================

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const formatDocumentDate = (date: string): string => {
  return new Date(date).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};
