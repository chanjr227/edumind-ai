import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  aiService,
  type AIMessage,
  type AISource,
  type ChatSession,
} from "../services/aiService";
import "../styles/AIAssistant.css";

function AIAssistant() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [error, setError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // ========================================
  // LOAD CHAT SESSIONS
  // ========================================

  const loadSessions = useCallback(async () => {
    try {
      const data = await aiService.getSessions();
      setSessions(data);
    } catch (err) {
      console.error("Failed to load chat sessions:", err);
      setError("Gagal memuat riwayat percakapan.");
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchSessions = async () => {
      try {
        const data = await aiService.getSessions();

        if (isMounted) {
          setSessions(data);
        }
      } catch (err) {
        console.error("Failed to load chat sessions:", err);

        if (isMounted) {
          setError("Gagal memuat riwayat percakapan.");
        }
      } finally {
        if (isMounted) {
          setSessionsLoading(false);
        }
      }
    };

    void fetchSessions();

    return () => {
      isMounted = false;
    };
  }, []);

  // ========================================
  // AUTO SCROLL
  // ========================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  // ========================================
  // SELECT EXISTING CHAT
  // ========================================

  const handleSelectSession = async (sessionId: number) => {
    if (loading || sessionId === activeSessionId) return;

    setLoading(true);
    setError("");

    try {
      const result = await aiService.getSession(sessionId);

      setActiveSessionId(result.session.id);
      setMessages(result.messages);
      setInput("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuka percakapan.",
      );
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  // ========================================
  // NEW CHAT
  // ========================================

  const handleNewChat = () => {
    if (loading) return;

    setActiveSessionId(null);
    setMessages([]);
    setInput("");
    setError("");

    inputRef.current?.focus();
  };

  // ========================================
  // SEND MESSAGE
  // ========================================

  const handleSendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const message = input.trim();

    if (!message || loading) return;

    setError("");
    setLoading(true);
    setInput("");

    const userMessage: AIMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      createdAt: new Date(),
    };

    setMessages((previous) => [...previous, userMessage]);

    try {
      let sessionId = activeSessionId;

      // Create a new session if no session is selected.
      if (!sessionId) {
        const newSession = await aiService.createSession();

        sessionId = newSession.id;

        setActiveSessionId(sessionId);
        setSessions((previous) => [newSession, ...previous]);
      }

      // Send message and receive answer + PDF sources.
      const result = await aiService.sendMessage(sessionId, message);

      const assistantMessage: AIMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: result.answer,
        createdAt: new Date(),
        sources: result.sources,
      };

      setMessages((previous) => [...previous, assistantMessage]);

      // Refresh chat history.
      await loadSessions();
    } catch (err) {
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

  // ========================================
  // RENAME CHAT
  // ========================================

  const handleRenameSession = async (session: ChatSession) => {
    const newTitle = window.prompt(
      "Masukkan judul percakapan baru:",
      session.title,
    );

    if (newTitle === null) return;

    const title = newTitle.trim();

    if (!title || title === session.title) return;

    try {
      const updatedSession = await aiService.renameSession(session.id, title);

      setSessions((previous) =>
        previous.map((item) =>
          item.id === session.id ? updatedSession : item,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengubah judul chat.",
      );
    }
  };

  // ========================================
  // DELETE CHAT
  // ========================================

  const handleDeleteSession = async (session: ChatSession) => {
    const confirmed = window.confirm(
      `Hapus percakapan "${session.title}"? Semua pesan di dalamnya juga akan dihapus.`,
    );

    if (!confirmed) return;

    try {
      await aiService.deleteSession(session.id);

      setSessions((previous) =>
        previous.filter((item) => item.id !== session.id),
      );

      if (activeSessionId === session.id) {
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus percakapan.",
      );
    }
  };

  // ========================================
  // KEYBOARD HANDLER
  // ========================================

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      if (input.trim() && !loading) {
        inputRef.current?.form?.requestSubmit();
      }
    }
  };

  // ========================================
  // RENDER SOURCE REFERENCES
  // ========================================

  const renderSources = (sources?: AISource[]) => {
    if (!sources || sources.length === 0) return null;

    return (
      <div className="ai-sources">
        <div className="ai-sources-heading">
          <span className="ai-sources-icon">▤</span>
          <span>Referensi Materi</span>
          <span className="ai-sources-count">{sources.length}</span>
        </div>

        <div className="ai-sources-list">
          {sources.map((source) => (
            <div
              key={`${source.documentId}-${source.chunkId}`}
              className="ai-source-card"
            >
              <div className="ai-source-file-icon">PDF</div>

              <div className="ai-source-details">
                <strong>{source.documentName}</strong>

                <span>
                  Bagian {source.chunkIndex + 1} · Chunk {source.chunkId}
                </span>
              </div>

              <div className="ai-source-score">
                <strong>{(source.score * 100).toFixed(1)}%</strong>
                <span>Similarity</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ========================================
  // SUGGESTIONS
  // ========================================

  const suggestions = [
    "Jelaskan apa itu JavaScript",
    "Bagaimana cara belajar React?",
    "Apa perbedaan HTML, CSS, dan JavaScript?",
    "Buatkan latihan dasar pemrograman",
  ];

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="ai-assistant-page">
      {/* CHAT HISTORY SIDEBAR */}

      <aside className="ai-history-sidebar">
        <div className="ai-history-header">
          <div>
            <span className="ai-history-eyebrow">YOUR WORKSPACE</span>
            <h2>Chat History</h2>
          </div>

          <button
            type="button"
            className="ai-history-add"
            onClick={handleNewChat}
            disabled={loading}
            title="New Chat"
          >
            +
          </button>
        </div>

        <button
          type="button"
          className={`ai-history-new-chat ${
            activeSessionId === null ? "active" : ""
          }`}
          onClick={handleNewChat}
          disabled={loading}
        >
          <span>✦</span>
          New Conversation
        </button>

        <div className="ai-history-list">
          <span className="ai-history-section-label">RECENT CONVERSATIONS</span>

          {sessionsLoading ? (
            <div className="ai-history-empty">Loading conversations...</div>
          ) : sessions.length === 0 ? (
            <div className="ai-history-empty">
              Belum ada percakapan. Mulai chat pertamamu!
            </div>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                className={`ai-history-item ${
                  activeSessionId === session.id ? "active" : ""
                }`}
              >
                <button
                  type="button"
                  className="ai-history-select"
                  onClick={() => void handleSelectSession(session.id)}
                  disabled={loading}
                  title={session.title}
                >
                  <span className="ai-history-chat-icon">◈</span>
                  <span className="ai-history-title">{session.title}</span>
                </button>

                <div className="ai-history-actions">
                  <button
                    type="button"
                    onClick={() => void handleRenameSession(session)}
                    title="Rename conversation"
                    aria-label={`Rename ${session.title}`}
                    disabled={loading}
                  >
                    ⋯
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteSession(session)}
                    title="Delete conversation"
                    aria-label={`Delete ${session.title}`}
                    disabled={loading}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="ai-history-footer">
          <span className="ai-status-dot" />
          <span>EduMind AI is ready</span>
        </div>
      </aside>

      {/* MAIN CHAT */}

      <section className="ai-chat-main">
        <div className="ai-assistant-header">
          <div className="ai-assistant-heading">
            <div className="ai-assistant-icon">✦</div>

            <div>
              <h1>AI Learning Assistant</h1>
              <p>
                Teman belajar cerdas yang siap membantu perjalanan belajarmu.
              </p>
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

                    {message.role === "assistant" &&
                      renderSources(message.sources)}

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

          {/* ERROR MESSAGE */}

          {error && (
            <div className="ai-error-message">
              <span>⚠</span>
              {error}
            </div>
          )}

          {/* MESSAGE INPUT */}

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
            EduMind AI dapat membuat kesalahan. Periksa kembali informasi
            penting yang diberikan.
          </p>
        </div>
      </section>
    </div>
  );
}

export default AIAssistant;
