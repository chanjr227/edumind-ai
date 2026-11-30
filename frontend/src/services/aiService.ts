import api from "./api";

// ========================================
// AI CHAT TYPES
// ========================================

export type AIMessageRole = "user" | "assistant";

export interface AIMessage {
  id: string;
  role: AIMessageRole;
  content: string;
  createdAt: Date;
}

export interface AIHistoryItem {
  role: AIMessageRole;
  content: string;
}

interface AIChatPayload {
  message: string;
  history: AIHistoryItem[];
}

interface AIChatResponse {
  success: boolean;
  message: string;
  data: {
    answer: string;
  };
}

// ========================================
// AI SERVICE
// ========================================

export const aiService = {
  async sendMessage(
    message: string,
    history: AIHistoryItem[] = [],
  ): Promise<string> {
    const payload: AIChatPayload = {
      message,
      history,
    };

    const response = await api.post<AIChatResponse>("/ai/chat", payload);

    if (!response.data.success || !response.data.data?.answer) {
      throw new Error(response.data.message || "Failed to get AI response.");
    }

    return response.data.data.answer;
  },
};
