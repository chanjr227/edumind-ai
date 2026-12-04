import api from "./api";

// ========================================
// AI CHAT TYPES
// ========================================

export type AIMessageRole = "user" | "assistant";

export interface AISource {
  sourceNumber: number;
  documentId: number;
  documentName: string;
  chunkId: number;
  chunkIndex: number;
  score: number;
}

export interface AILessonSource {
  sourceNumber: number;
  lessonId: number;
  lessonTitle: string;
  courseTitle: string;
}

export interface AIMessage {
  id: string;
  role: AIMessageRole;
  content: string;
  createdAt: Date;
  sources?: AISource[];
  lessonSource?: AILessonSource | null;
}

export interface ChatSession {
  id: number;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    messages: number;
  };
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

interface ChatSessionsData {
  sessions?: RawChatSession[];
}

interface RawChatMessage {
  id: number;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
}

interface RawChatSession {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  _count?: {
    messages: number;
  };
  messages?: RawChatMessage[];
}

interface ChatSessionData {
  session?: RawChatSession;
}

interface CreateSessionData {
  session?: RawChatSession;
}

interface ChatResponseData {
  sessionId: number;
  answer: string;
  sources?: AISource[];
  lessonSource?: AILessonSource | null;
}

// ========================================
// RESPONSE HELPERS
// ========================================

function getResponseError(
  response: ApiResponse<unknown>,
  fallback: string,
): Error {
  return new Error(response.message || fallback);
}

function parseSession(session: RawChatSession): ChatSession {
  return {
    id: session.id,
    title: session.title,
    createdAt: new Date(session.createdAt),
    updatedAt: new Date(session.updatedAt),
    _count: session._count,
  };
}

function parseMessage(message: RawChatMessage): AIMessage {
  return {
    id: String(message.id),
    role: message.role === "USER" ? "user" : "assistant",
    content: message.content,
    createdAt: new Date(message.createdAt),
  };
}

// ========================================
// AI SERVICE
// ========================================

export const aiService = {
  // GET ALL CHAT SESSIONS

  async getSessions(): Promise<ChatSession[]> {
    const response =
      await api.get<ApiResponse<ChatSessionsData>>("/ai/sessions");

    const result = response.data;

    if (!result?.success) {
      throw getResponseError(result, "Failed to load chat history.");
    }

    const sessions = Array.isArray(result.data)
      ? result.data
      : result.data?.sessions;

    if (!Array.isArray(sessions)) {
      console.error("Invalid chat sessions response:", result);
      throw new Error("Format data riwayat chat dari server tidak valid.");
    }

    return sessions.map(parseSession);
  },

  // CREATE NEW CHAT SESSION

  async createSession(title = "New Chat"): Promise<ChatSession> {
    const response = await api.post<ApiResponse<CreateSessionData>>(
      "/ai/sessions",
      { title },
    );

    const result = response.data;
    const session = result?.data?.session;

    if (!result?.success || !session) {
      throw getResponseError(result, "Failed to create chat.");
    }

    return parseSession(session);
  },

  // GET CHAT SESSION DETAIL

  async getSession(
    sessionId: number,
  ): Promise<{ session: ChatSession; messages: AIMessage[] }> {
    const response = await api.get<ApiResponse<ChatSessionData>>(
      `/ai/sessions/${sessionId}`,
    );

    const result = response.data;
    const session = result?.data?.session;

    if (!result?.success || !session) {
      throw getResponseError(result, "Failed to load conversation.");
    }

    const messages = Array.isArray(session.messages)
      ? session.messages.map(parseMessage)
      : [];

    return {
      session: parseSession(session),
      messages,
    };
  },

  // SEND MESSAGE TO GEMINI + RAG

  async sendMessage(
    sessionId: number,
    message: string,
    lessonId?: number,
  ): Promise<ChatResponseData> {
    const response = await api.post<ApiResponse<ChatResponseData>>("/ai/chat", {
      sessionId,
      message,
      ...(lessonId !== undefined ? { lessonId } : {}),
    });

    const result = response.data;
    const data = result?.data;

    if (!result?.success || !data?.answer) {
      throw getResponseError(result, "Failed to get AI response.");
    }

    return {
      sessionId: data.sessionId,
      answer: data.answer,
      sources: Array.isArray(data.sources) ? data.sources : [],
      lessonSource: data.lessonSource ?? null,
    };
  },

  // RENAME CHAT SESSION

  async renameSession(sessionId: number, title: string): Promise<ChatSession> {
    const response = await api.patch<ApiResponse<CreateSessionData>>(
      `/ai/sessions/${sessionId}`,
      { title },
    );

    const result = response.data;
    const session = result?.data?.session;

    if (!result?.success || !session) {
      throw getResponseError(result, "Failed to rename conversation.");
    }

    return parseSession(session);
  },

  // DELETE CHAT SESSION

  async deleteSession(sessionId: number): Promise<void> {
    const response = await api.delete<ApiResponse<unknown>>(
      `/ai/sessions/${sessionId}`,
    );

    if (!response.data?.success) {
      throw getResponseError(response.data, "Failed to delete conversation.");
    }
  },
};
