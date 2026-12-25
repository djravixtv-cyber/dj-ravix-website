import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteAdminMixComment,
  getAdminMixComments,
  StaleDjangoSessionError,
  updateAdminMixCommentStatus,
  type AdminMixComment,
  type AdminMixCommentStatus,
} from "../lib/djangoAuth";
import "./AdminMixCommentManagement.css";

type CommentFilterStatus = "all" | AdminMixCommentStatus;

const COMMENT_FILTERS: ReadonlyArray<{
  value: CommentFilterStatus;
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

function formatDateTime(value: string): string {
  if (!value) {
    return "Date unavailable";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function statusLabel(status: AdminMixCommentStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function AdminMixCommentManagement() {
  const [comments, setComments] = useState<AdminMixComment[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CommentFilterStatus>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyCommentId, setBusyCommentId] = useState<number | null>(null);

  const refreshComments = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      setComments(await getAdminMixComments());
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setListError(
          error instanceof Error
            ? error.message
            : "Could not load mix comments.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshComments);
  }, [refreshComments]);

  const statusCounts = useMemo(() => {
    const counts: Record<CommentFilterStatus, number> = {
      all: comments.length,
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    for (const comment of comments) {
      counts[comment.status] += 1;
    }
    return counts;
  }, [comments]);

  const filteredComments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return comments.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return [
        item.mix_title,
        item.commenter_name,
        item.comment_text,
        item.status,
        String(item.id),
        item.user_id === null ? "" : String(item.user_id),
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query);
    });
  }, [comments, search, statusFilter]);

  async function handleModeration(
    comment: AdminMixComment,
    nextStatus: AdminMixCommentStatus,
  ) {
    if (comment.status === nextStatus) {
      return;
    }

    setBusyCommentId(comment.id);
    setOperationError(null);
    setNotice(null);
    try {
      await updateAdminMixCommentStatus(comment.id, nextStatus);
      await refreshComments();
      setNotice(
        `Comment by ${comment.commenter_name} was ${
          nextStatus === "approved" ? "approved" : "rejected"
        }.`,
      );
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not ${nextStatus === "approved" ? "approve" : "reject"} comment.`,
        );
      }
    } finally {
      setBusyCommentId(null);
    }
  }

  async function handleDelete(comment: AdminMixComment) {
    if (
      !window.confirm(
        `Delete comment by ${comment.commenter_name} on “${comment.mix_title}”? This cannot be undone.`,
      )
    ) {
      return;
    }

    setBusyCommentId(comment.id);
    setOperationError(null);
    setNotice(null);
    try {
      await deleteAdminMixComment(comment.id);
      await refreshComments();
      setNotice(`Comment by ${comment.commenter_name} was deleted.`);
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : "Could not delete comment.",
        );
      }
    } finally {
      setBusyCommentId(null);
    }
  }

  const isMutating = busyCommentId !== null;

  return (
    <section
      className="mix-comment-management"
      aria-labelledby="mix-comment-management-title"
    >
      <div className="mix-comment-management__heading">
        <div>
          <h2 id="mix-comment-management-title">Mix Comments</h2>
          <p>Approve, reject, or delete listener comments on mixes.</p>
        </div>
        <button
          type="button"
          className="mix-comment-management__button"
          onClick={() => void refreshComments()}
          disabled={isLoading || isMutating}
        >
          {isLoading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {notice && (
        <p className="mix-comment-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && (
        <p className="mix-comment-management__error" role="alert">
          {operationError}
        </p>
      )}

      {isLoading && comments.length === 0 && (
        <p className="mix-comment-management__loading" role="status">
          Loading mix comments…
        </p>
      )}

      {listError && (
        <div className="mix-comment-management__error" role="alert">
          <p>Could not load mix comments: {listError}</p>
          <button
            type="button"
            className="mix-comment-management__button"
            onClick={() => void refreshComments()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      <div
        className="mix-comment-management__status-tabs"
        role="group"
        aria-label="Filter comments by moderation status"
      >
        {COMMENT_FILTERS.map((filter) => {
          const isActive = statusFilter === filter.value;
          return (
            <button
              key={filter.value}
              type="button"
              className={`mix-comment-management__tab ${
                isActive ? "mix-comment-management__tab--active" : ""
              }`}
              aria-pressed={isActive}
              onClick={() => setStatusFilter(filter.value)}
            >
              <span>{filter.label}</span>
              <span className="mix-comment-management__tab-count">
                {statusCounts[filter.value]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mix-comment-management__filters">
        <label>
          Search comments
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Mix name, commenter, comment text…"
          />
        </label>
      </div>

      <div className="mix-comment-management__table-wrap">
        <table className="mix-comment-management__table">
          <thead>
            <tr>
              <th scope="col">Mix</th>
              <th scope="col">Commenter</th>
              <th scope="col">Comment</th>
              <th scope="col">Date</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredComments.map((comment) => {
              const isRowBusy = busyCommentId === comment.id;
              return (
                <tr key={comment.id}>
                  <td data-label="Mix">
                    <strong>{comment.mix_title}</strong>
                  </td>
                  <td data-label="Commenter">
                    <strong>{comment.commenter_name}</strong>
                    {comment.user_id !== null && (
                      <span>User ID: {comment.user_id}</span>
                    )}
                  </td>
                  <td data-label="Comment">
                    <p className="mix-comment-management__comment-text">
                      {comment.comment_text || "No comment text"}
                    </p>
                  </td>
                  <td data-label="Date">{formatDateTime(comment.created_at)}</td>
                  <td data-label="Status">
                    <span
                      className={`mix-comment-management__status mix-comment-management__status--${comment.status}`}
                    >
                      {statusLabel(comment.status)}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="mix-comment-management__actions">
                      <button
                        type="button"
                        className="mix-comment-management__button mix-comment-management__button--approve"
                        onClick={() => void handleModeration(comment, "approved")}
                        disabled={isMutating || comment.status === "approved"}
                      >
                        {isRowBusy ? "Working…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        className="mix-comment-management__button mix-comment-management__button--reject"
                        onClick={() => void handleModeration(comment, "rejected")}
                        disabled={isMutating || comment.status === "rejected"}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        className="mix-comment-management__button mix-comment-management__button--danger"
                        onClick={() => void handleDelete(comment)}
                        disabled={isMutating}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!isLoading && !listError && filteredComments.length === 0 && (
              <tr>
                <td colSpan={6} className="mix-comment-management__empty">
                  {comments.length === 0
                    ? "No mix comments yet."
                    : "No comments match the current filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
