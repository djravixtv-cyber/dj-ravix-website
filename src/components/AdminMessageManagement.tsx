import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAdminMessage,
  getAdminMessages,
  StaleDjangoSessionError,
  updateAdminMessage,
  type AdminMessage,
  type AdminMessageStatus,
} from "../lib/djangoAuth";
import "./AdminMessageManagement.css";

const MESSAGE_STATUSES: AdminMessageStatus[] = [
  "new",
  "read",
  "replied",
  "resolved",
];

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function statusLabel(status: AdminMessageStatus): string {
  return status;
}

export default function AdminMessageManagement() {
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<AdminMessage | null>(
    null,
  );
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [statusDraft, setStatusDraft] = useState<AdminMessageStatus>("new");
  const [replyDraft, setReplyDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const refreshMessages = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      setMessages(await getAdminMessages());
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setListError(
          error instanceof Error ? error.message : "Could not load messages.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshMessages);
  }, [refreshMessages]);

  useEffect(() => {
    if (!selectedMessage) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSaving) {
        setSelectedMessage(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, selectedMessage]);

  const filteredMessages = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return messages.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return [
        item.sender_name,
        item.sender_email,
        item.subject,
        item.message,
        item.admin_reply,
        item.status,
        String(item.id),
        item.user === null ? "" : String(item.user),
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query);
    });
  }, [messages, search, statusFilter]);

  async function openMessageDetails(message: AdminMessage) {
    setSelectedMessage(message);
    setStatusDraft(message.status);
    setReplyDraft(message.admin_reply);
    setOperationError(null);
    setNotice(null);
    setIsLoadingDetail(true);
    try {
      const fresh = await getAdminMessage(message.id);
      setSelectedMessage(fresh);
      setStatusDraft(fresh.status);
      setReplyDraft(fresh.admin_reply);
      setMessages((current) =>
        current.map((item) => (item.id === fresh.id ? fresh : item)),
      );
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : "Could not load the full message details.",
        );
      }
    } finally {
      setIsLoadingDetail(false);
    }
  }

  async function saveMessageUpdates() {
    if (!selectedMessage) {
      return;
    }

    const changes: {
      status?: AdminMessageStatus;
      admin_reply?: string;
    } = {};
    if (statusDraft !== selectedMessage.status) {
      changes.status = statusDraft;
    }
    if (replyDraft !== selectedMessage.admin_reply) {
      changes.admin_reply = replyDraft;
    }
    if (Object.keys(changes).length === 0) {
      return;
    }

    setIsSaving(true);
    setOperationError(null);
    setNotice(null);
    try {
      const updated = await updateAdminMessage(selectedMessage.id, changes);
      setMessages((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setSelectedMessage(updated);
      setStatusDraft(updated.status);
      setReplyDraft(updated.admin_reply);
      setNotice("Message updated.");
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error ? error.message : "Could not update message.",
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  const hasPendingChanges =
    selectedMessage !== null &&
    (statusDraft !== selectedMessage.status ||
      replyDraft !== selectedMessage.admin_reply);

  return (
    <section
      className="message-management"
      aria-labelledby="message-management-title"
    >
      <div className="message-management__heading">
        <div>
          <h2 id="message-management-title">Customer Messages</h2>
          <p>Review inbox messages and update status or admin replies.</p>
        </div>
        <button
          type="button"
          className="message-management__button"
          onClick={() => void refreshMessages()}
          disabled={isLoading || isSaving}
        >
          {isLoading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {notice && (
        <p className="message-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && !selectedMessage && (
        <p className="message-management__error" role="alert">
          {operationError}
        </p>
      )}

      {isLoading && messages.length === 0 && (
        <p className="message-management__loading" role="status">
          Loading customer messages…
        </p>
      )}

      {listError && (
        <div className="message-management__error" role="alert">
          <p>Could not load messages: {listError}</p>
          <button
            type="button"
            className="message-management__button"
            onClick={() => void refreshMessages()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      <div className="message-management__filters">
        <label>
          Search messages
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Sender, subject, email…"
          />
        </label>
        <label>
          Status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            {MESSAGE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="message-management__table-wrap">
        <table className="message-management__table">
          <thead>
            <tr>
              <th scope="col">Sender</th>
              <th scope="col">Subject</th>
              <th scope="col">Status</th>
              <th scope="col">Received</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredMessages.map((message) => (
              <tr key={message.id}>
                <td data-label="Sender">
                  <strong>{message.sender_name}</strong>
                  <span>{message.sender_email}</span>
                </td>
                <td data-label="Subject">
                  <strong>{message.subject}</strong>
                  <span className="message-management__preview">
                    {message.message}
                  </span>
                </td>
                <td data-label="Status">
                  <span
                    className={`message-management__status message-management__status--${message.status}`}
                  >
                    {statusLabel(message.status)}
                  </span>
                </td>
                <td data-label="Received">
                  {formatDateTime(message.created_at)}
                </td>
                <td data-label="Details">
                  <button
                    type="button"
                    className="message-management__button"
                    onClick={() => void openMessageDetails(message)}
                  >
                    View
                  </button>
                </td>
              </tr>
            ))}
            {!isLoading && !listError && filteredMessages.length === 0 && (
              <tr>
                <td colSpan={5} className="message-management__empty">
                  {messages.length === 0
                    ? "No customer messages yet."
                    : "No messages match the current search and status filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selectedMessage && (
        <div
          className="message-details__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) {
              setSelectedMessage(null);
            }
          }}
        >
          <section
            className="message-details"
            role="dialog"
            aria-modal="true"
            aria-labelledby="message-details-title"
          >
            <div className="message-details__heading">
              <h3 id="message-details-title">Message details</h3>
              <button
                type="button"
                className="message-management__button"
                onClick={() => setSelectedMessage(null)}
                aria-label="Close message details"
                disabled={isSaving}
              >
                Close
              </button>
            </div>

            {isLoadingDetail && (
              <p className="message-management__loading" role="status">
                Loading latest message details…
              </p>
            )}
            {operationError && (
              <p className="message-management__error" role="alert">
                {operationError}
              </p>
            )}
            {notice && (
              <p className="message-management__notice" role="status">
                {notice}
              </p>
            )}

            <dl className="message-details__grid">
              <dt>Sender</dt>
              <dd>{selectedMessage.sender_name}</dd>
              <dt>Email</dt>
              <dd>{selectedMessage.sender_email}</dd>
              <dt>User ID</dt>
              <dd>
                {selectedMessage.user === null
                  ? "Guest / not linked"
                  : selectedMessage.user}
              </dd>
              <dt>Subject</dt>
              <dd>{selectedMessage.subject}</dd>
              <dt>Status</dt>
              <dd>
                <span
                  className={`message-management__status message-management__status--${selectedMessage.status}`}
                >
                  {statusLabel(selectedMessage.status)}
                </span>
              </dd>
              <dt>Received</dt>
              <dd>{formatDateTime(selectedMessage.created_at)}</dd>
              <dt>Updated</dt>
              <dd>{formatDateTime(selectedMessage.updated_at)}</dd>
            </dl>

            <div className="message-details__body">
              <h4>Message</h4>
              <p>{selectedMessage.message}</p>
            </div>

            <div className="message-details__edit">
              <label>
                Status
                <select
                  value={statusDraft}
                  onChange={(event) => {
                    const status = MESSAGE_STATUSES.find(
                      (candidate) => candidate === event.target.value,
                    );
                    if (status) {
                      setStatusDraft(status);
                    }
                  }}
                  disabled={isSaving || isLoadingDetail}
                >
                  {MESSAGE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel(status)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="message-details__reply">
                Admin reply
                <textarea
                  value={replyDraft}
                  onChange={(event) => setReplyDraft(event.target.value)}
                  rows={5}
                  disabled={isSaving || isLoadingDetail}
                  placeholder="Optional reply stored with this message"
                />
              </label>

              <button
                type="button"
                className="message-management__button message-management__button--primary"
                onClick={() => void saveMessageUpdates()}
                disabled={
                  isSaving || isLoadingDetail || !hasPendingChanges
                }
              >
                {isSaving ? "Saving…" : "Save updates"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
