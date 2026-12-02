import axios from "axios";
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

export interface RagChunk {
  id: number;
  chunkIndex: number;
  content: string;
  createdAt: string;
}

export interface RagDocumentDetail extends RagDocument {
  chunks: RagChunk[];
  totalChunks: number;
  totalCharacters: number;
}

// Semantic Search Result
export interface RagSearchResult {
  chunkId: number;
  chunkIndex: number;
  content: string;
  document: {
    id: number;
    originalName: string;
  };
  score: number;
}

// Semantic Search Response
export interface RagSearchResponse {
  query: string;
  results: RagSearchResult[];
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

  // Get document details and extracted chunks
  async getDocumentDetail(id: number): Promise<RagDocumentDetail> {
    const response = await api.get<ApiResponse<RagDocumentDetail>>(
      `/rag/documents/${id}`,
    );

    if (!response.data.success) {
      throw new Error("Failed to fetch document details.");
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

    try {
      const response = await api.post<ApiResponse<UploadDocumentResponse>>(
        "/rag/upload",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
          onUploadProgress: (event) => {
            if (event.total) {
              const percentage = Math.round((event.loaded * 100) / event.total);

              onUploadProgress?.(percentage);
            }
          },
        },
      );

      if (!response.data.success) {
        throw new Error(response.data.message || "Failed to upload document.");
      }

      return response.data.data;
    } catch (error) {
      if (axios.isAxiosError<ApiResponse<UploadDocumentResponse>>(error)) {
        const message = error.response?.data?.message;

        if (message) {
          throw new Error(message, { cause: error });
        }
      }

      throw error;
    }
  },

  // Delete document and its chunks
  async deleteDocument(id: number): Promise<void> {
    const response = await api.delete<ApiResponse<null>>(
      `/rag/documents/${id}`,
    );

    if (!response.data.success) {
      throw new Error("Failed to delete document.");
    }
  },

  // Semantic search across uploaded documents
  async searchDocuments(query: string): Promise<RagSearchResponse> {
    const response = await api.post<ApiResponse<RagSearchResponse>>(
      "/rag/search",
      { query: query.trim() },
    );

    if (!response.data.success) {
      throw new Error("Semantic search failed.");
    }

    return response.data.data;
  },
};

// ========================================
// HELPERS
// ========================================

// Format file size
export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

// Format document date
export const formatDocumentDate = (date: string): string => {
  return new Date(date).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

// Format similarity score as percentage
export const formatSimilarityScore = (score: number): string => {
  return `${(score * 100).toFixed(1)}%`;
};
