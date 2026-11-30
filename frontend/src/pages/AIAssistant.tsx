import { useEffect, useRef, useState, type FormEvent } from "react";
import { aiService, type AIMessage } from "../services/aiService";
import "../styles/AIAssistant.css";

function AIAssistant() {
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  const handleSendMessage = async (event: FormEvent) => {
    event.preventDefault();

    const message = input.trim();

    if (!message || loading) return;

    const userMessage: AIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      createdAt: new Date(),
    };

    // Kirim riwayat sebelum pesan terbaru ke backend.
    const history = messages.map((item) => ({
      role: item.role,
      content: item.content,
    }));

    setMessages((previous) => [...previous, userMessage]);
    setInput("");
    setError("");
    setLoading(true);

    try {
      const answer = await aiService.sendMessage(message, history);

      const assistantMessage: AIMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: answer,
        createdAt: new Date(),
      };

      setMessages((previous) => [...previous, assistantMessage]);
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghubungi AI.";

      setError(errorMessage);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleNewChat = () => {
    if (loading) return;

    setMessages([]);
    setInput("");
    setError("");
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      if (input.trim() && !loading) {
        inputRef.current?.form?.requestSubmit();
      }
    }
  };

  const suggestions = [
    "Jelaskan apa itu JavaScript",
    "Bagaimana cara belajar React?",
    "Apa perbedaan HTML, CSS, dan JavaScript?",
    "Buatkan latihan dasar pemrograman",
  ];

  return (
    <div className="ai-assistant-page">
      <div className="ai-assistant-header">
        <div className="ai-assistant-heading">
          <div className="ai-assistant-icon">✦</div>

          <div>
            <h1>AI Learning Assistant</h1>
            <p>Teman belajar cerdas yang siap membantu perjalanan belajarmu.</p>
          </div>
        </div>

        <button
          type="button"
          className="ai-new-chat-button"
          onClick={handleNewChat}
          disabled={loading}
        >
          <span>＋</span> New Chat
        </button>
      </div>

      <div className="ai-chat-container">
        {messages.length === 0 ? (
          <div className="ai-welcome">
            <div className="ai-welcome-icon">✦</div>

            <span className="ai-welcome-label">YOUR PERSONAL AI TUTOR</span>

            <h2>
              What would you like
              <br />
              to learn today?
            </h2>

            <p>
              Tanyakan materi pelajaran, diskusikan konsep, atau minta bantuan
              memahami kode pemrograman.
            </p>

            <div className="ai-suggestions">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setInput(suggestion)}
                >
                  <span>✧</span>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="ai-messages">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`ai-message-row ${message.role}`}
              >
                {message.role === "assistant" && (
                  <div className="ai-message-avatar">✦</div>
                )}

                <div className="ai-message-content">
                  <div className="ai-message-name">
                    {message.role === "assistant" ? "EduMind AI" : "You"}
                  </div>

                  <div className="ai-message-bubble">{message.content}</div>

                  <span className="ai-message-time">
                    {message.createdAt.toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                {message.role === "user" && (
                  <div className="ai-user-avatar">U</div>
                )}
              </div>
            ))}

            {loading && (
              <div className="ai-message-row assistant">
                <div className="ai-message-avatar">✦</div>

                <div className="ai-message-content">
                  <div className="ai-message-name">EduMind AI</div>

                  <div className="ai-typing">
                    <span />
                    <span />
                    <span />
                    <small>EduMind AI sedang berpikir...</small>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}

        {error && (
          <div className="ai-error-message">
            <span>⚠</span>
            {error}
          </div>
        )}

        <form className="ai-input-form" onSubmit={handleSendMessage}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tanyakan sesuatu kepada EduMind AI..."
            rows={1}
            disabled={loading}
          />

          <div className="ai-input-footer">
            <span>Enter untuk mengirim · Shift + Enter untuk baris baru</span>

            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
            >
              {loading ? "..." : "↑"}
            </button>
          </div>
        </form>

        <p className="ai-disclaimer">
          EduMind AI dapat membuat kesalahan. Periksa kembali informasi penting
          yang diberikan.
        </p>
      </div>
    </div>
  );
}

export default AIAssistant;
