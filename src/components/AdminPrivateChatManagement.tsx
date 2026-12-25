import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { RefreshCw, Send, User } from "lucide-react";
import {
  getAdminChatMessages,
  sendAdminChatMessage,
  StaleDjangoSessionError,
  type AdminChatMessage,
} from "../lib/djangoAuth";
import "./AdminPrivateChatManagement.css";

interface ChatConversation {
  userId: number;
  userEmail: string;
  messages: AdminChatMessage[];
  lastMessage: AdminChatMessage;
}

function formatDateTime(value: string): string {
  if (!value) {
    return "Date unavailable";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function AdminPrivateChatManagement() {
  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [replyDraft, setReplyDraft] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const refreshMessages = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      const data = await getAdminChatMessages();
      setMessages(data);
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setListError(
          error instanceof Error
            ? error.message
            : "Could not load private chat messages.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshMessages);
  }, [refreshMessages]);

  const conversations = useMemo<ChatConversation[]>(() => {
    const grouped = new Map<number, AdminChatMessage[]>();
    for (const msg of messages) {
      const list = grouped.get(msg.user);
      if (list) {
        list.push(msg);
      } else {
        grouped.set(msg.user, [msg]);
      }
    }

    const result: ChatConversation[] = [];
    for (const [userId, userMessages] of grouped.entries()) {
      const sorted = [...userMessages].sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      );
      const lastMessage = sorted[sorted.length - 1];
      result.push({
        userId,
        userEmail: lastMessage.user_email,
        messages: sorted,
        lastMessage,
      });
    }

    return result.sort(
      (a, b) =>
        new Date(b.lastMessage.created_at).getTime() -
        new Date(a.lastMessage.created_at).getTime(),
    );
  }, [messages]);

  useEffect(() => {
    if (conversations.length === 0) {
      setSelectedUserId(null);
      return;
    }
    if (
      selectedUserId === null ||
      !conversations.some((conv) => conv.userId === selectedUserId)
    ) {
      setSelectedUserId(conversations[0].userId);
    }
  }, [conversations, selectedUserId]);

  const filteredConversations = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) {
      return conversations;
    }
    return conversations.filter(
      (conv) =>
        conv.userEmail.toLocaleLowerCase().includes(query) ||
        String(conv.userId).includes(query) ||
        conv.messages.some((msg) =>
          msg.message.toLocaleLowerCase().includes(query),
        ),
    );
  }, [conversations, search]);

  const activeConversation = useMemo(
    () =>
      conversations.find((conv) => conv.userId === selectedUserId) ?? null,
    [conversations, selectedUserId],
  );

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConversation?.userId, activeConversation?.messages.length]);

  async function submitReply() {
    if (!activeConversation || isSending) {
      return;
    }
    const trimmed = replyDraft.trim();
    if (!trimmed) {
      setSendError("Reply message cannot be empty.");
      return;
    }
    if (trimmed.length > 5000) {
      setSendError("Reply message cannot exceed 5000 characters.");
      return;
    }

    setIsSending(true);
    setSendError(null);
    setNotice(null);
    try {
      await sendAdminChatMessage(activeConversation.userId, trimmed);
      setReplyDraft("");
      await refreshMessages();
      setNotice(`Reply sent to ${activeConversation.userEmail}.`);
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setSendError(
          error instanceof Error ? error.message : "Could not send reply.",
        );
      }
    } finally {
      setIsSending(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitReply();
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void submitReply();
    }
  }

  return (
    <section
      className="private-chat-management"
      aria-labelledby="private-chat-title"
    >
      <div className="private-chat-management__heading">
        <div>
          <h2 id="private-chat-title">Private Admin Chat</h2>
          <p>View private listener conversations and send direct replies.</p>
        </div>
        <button
          type="button"
          className="private-chat-management__button"
          onClick={() => void refreshMessages()}
          disabled={isLoading || isSending}
        >
          <RefreshCw size={15} aria-hidden />
          <span>{isLoading ? "Refreshing…" : "Refresh"}</span>
        </button>
      </div>

      {notice && (
        <p className="private-chat-management__notice" role="status">
          {notice}
        </p>
      )}

      {listError && (
        <div className="private-chat-management__error" role="alert">
          <p>Could not load private chat messages: {listError}</p>
          <button
            type="button"
            className="private-chat-management__button"
            onClick={() => void refreshMessages()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      {isLoading && messages.length === 0 ? (
        <p className="private-chat-management__loading" role="status">
          Loading private chat conversations…
        </p>
      ) : !listError && conversations.length === 0 ? (
        <div className="private-chat-management__empty">
          No private chat conversations yet.
        </div>
      ) : (
        <div className="private-chat-layout">
          <aside
            className="private-chat-sidebar"
            aria-label="Conversations"
          >
            <div className="private-chat-sidebar__search">
              <label>
                Search conversations
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Email, user ID, message…"
                />
              </label>
            </div>

            <div className="private-chat-sidebar__list">
              {filteredConversations.length === 0 ? (
                <p className="private-chat-sidebar__empty">
                  No conversations match your search.
                </p>
              ) : (
                filteredConversations.map((conv) => {
                  const isActive = conv.userId === selectedUserId;
                  return (
                    <button
                      key={conv.userId}
                      type="button"
                      className={`private-chat-conv ${
                        isActive ? "private-chat-conv--active" : ""
                      }`}
                      onClick={() => {
                        setSelectedUserId(conv.userId);
                        setSendError(null);
                        setNotice(null);
                      }}
                    >
                      <div className="private-chat-conv__top">
                        <strong>{conv.userEmail}</strong>
                        <span>{conv.messages.length}</span>
                      </div>
                      <p className="private-chat-conv__preview">
                        {conv.lastMessage.sender === "admin" ? "You: " : ""}
                        {conv.lastMessage.message}
                      </p>
                      <time className="private-chat-conv__time">
                        {formatDateTime(conv.lastMessage.created_at)}
                      </time>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <div className="private-chat-thread">
            {!activeConversation ? (
              <div className="private-chat-thread__empty">
                Select a conversation to view message history.
              </div>
            ) : (
              <>
                <header className="private-chat-thread__header">
                  <div className="private-chat-thread__user">
                    <User size={18} aria-hidden />
                    <div>
                      <h3>{activeConversation.userEmail}</h3>
                      <p>
                        User ID: {activeConversation.userId} ·{" "}
                        {activeConversation.messages.length} message
                        {activeConversation.messages.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                </header>

                <div
                  className="private-chat-thread__messages"
                  aria-live="polite"
                >
                  {activeConversation.messages.map((msg) => {
                    const isAdmin = msg.sender === "admin";
                    const senderLabel = isAdmin ? "Owner" : msg.user_email;
                    const recipientLabel = isAdmin ? msg.user_email : "Owner";

                    return (
                      <article
                        key={msg.id}
                        className={`private-chat-bubble ${
                          isAdmin
                            ? "private-chat-bubble--admin"
                            : "private-chat-bubble--user"
                        }`}
                      >
                        <div className="private-chat-bubble__meta">
                          <span className="private-chat-bubble__participants">
                            <strong>{senderLabel}</strong> →{" "}
                            <span>{recipientLabel}</span>
                          </span>
                          <time className="private-chat-bubble__time">
                            {formatDateTime(msg.created_at)}
                          </time>
                        </div>
                        <p className="private-chat-bubble__text">
                          {msg.message}
                        </p>
                      </article>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                <form
                  className="private-chat-composer"
                  onSubmit={handleFormSubmit}
                >
                  {sendError && (
                    <p className="private-chat-management__error" role="alert">
                      {sendError}
                    </p>
                  )}
                  <label className="private-chat-composer__label">
                    Reply to {activeConversation.userEmail}
                    <textarea
                      rows={3}
                      value={replyDraft}
                      onChange={(event) => setReplyDraft(event.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder="Write a private reply… (Ctrl+Enter to send)"
                      maxLength={5000}
                      disabled={isSending}
                    />
                  </label>
                  <div className="private-chat-composer__actions">
                    <span className="private-chat-composer__count">
                      {replyDraft.length}/5000
                    </span>
                    <button
                      type="submit"
                      className="private-chat-management__button private-chat-management__button--primary"
                      disabled={isSending || !replyDraft.trim()}
                    >
                      <Send size={15} aria-hidden />
                      <span>{isSending ? "Sending…" : "Send Reply"}</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
