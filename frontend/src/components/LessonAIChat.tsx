import { useState, type FormEvent } from "react";
import {
  aiService,
  type AIMessage,
  type AISource,
} from "../services/aiService";
import "../styles/LessonAIChat.css";

interface LessonAIChatProps {
  lessonId: number;
  lessonTitle: string;
}

function LessonAIChat({ lessonId, lessonTitle }: LessonAIChatProps) {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = input.trim();

    if (!message || loading) return;

    setInput("");
    setError("");
    setLoading(true);
    setMessages((previous) => [
      ...previous,
      {
        id: crypto.randomUUID(),
        role: "user",
        content: message,
        createdAt: new Date(),
      },
    ]);

    try {
      let activeSessionId = sessionId;

      if (!activeSessionId) {
        const session = await aiService.createSession();
        activeSessionId = session.id;
        setSessionId(activeSessionId);
      }

      const result = await aiService.sendMessage(
        activeSessionId,
        message,
        lessonId,
      );

      setMessages((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.answer,
          createdAt: new Date(),
          sources: result.sources,
          lessonSource: result.lessonSource,
        },
      ]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Gagal menghubungi AI. Silakan coba lagi.",
      );
    } finally {
      setLoading(false);
    }
  };

  const renderSources = (sources?: AISource[]) => {
    if (!sources?.length) return null;

    return (
      <div className="lesson-ai-sources">
        {sources.map((source) => (
          <span key={`${source.documentId}-${source.chunkId}`}>
            [Sumber {source.sourceNumber}] {source.documentName}
          </span>
        ))}
      </div>
    );
  };

  return (
    <section className="lesson-ai-chat" aria-label="AI lesson assistant">
      <div className="lesson-ai-chat-heading">
        <div>
          <span>AI LEARNING ASSISTANT</span>
          <h3>Tanya tentang lesson ini</h3>
          <p>Jawaban akan mengutamakan materi “{lessonTitle}”.</p>
        </div>
        <span className="lesson-ai-chat-icon" aria-hidden="true">
          ✦
        </span>
      </div>

      {messages.length > 0 && (
        <div className="lesson-ai-messages" aria-live="polite">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`lesson-ai-message ${message.role}`}
            >
              <strong>{message.role === "assistant" ? "EduMind AI" : "Kamu"}</strong>
              <p>{message.content}</p>
              {message.role === "assistant" && message.lessonSource && (
                <div className="lesson-ai-sources">
                  <span>
                    [Sumber {message.lessonSource.sourceNumber}] Lesson:{" "}
                    {message.lessonSource.lessonTitle}
                  </span>
                </div>
              )}
              {message.role === "assistant" && renderSources(message.sources)}
            </div>
          ))}
          {loading && (
            <div className="lesson-ai-pending" role="status">
              EduMind AI sedang menyiapkan jawaban...
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="lesson-ai-error" role="alert">
          {error}
        </p>
      )}

      <form className="lesson-ai-form" onSubmit={handleSubmit}>
        <label className="lesson-ai-input-label" htmlFor={`lesson-ai-${lessonId}`}>
          Pertanyaan
        </label>
        <textarea
          id={`lesson-ai-${lessonId}`}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Contoh: Apa perbedaan HTML dan CSS?"
          rows={2}
          disabled={loading}
        />
        <button type="submit" disabled={!input.trim() || loading}>
          {loading ? "Mengirim..." : "Tanya AI"}
        </button>
      </form>
    </section>
  );
}

export default LessonAIChat;
