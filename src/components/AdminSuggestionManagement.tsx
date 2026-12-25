import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteAdminSuggestion,
  getAdminSuggestions,
  StaleDjangoSessionError,
  updateAdminSuggestionStatus,
  type AdminSuggestion,
  type AdminSuggestionStatus,
} from "../lib/djangoAuth";
import "./AdminSuggestionManagement.css";

interface AdminSuggestionManagementProps {
  onSuggestionsChanged?: () => void;
}

const SUGGESTION_FILTER_STATUSES: AdminSuggestionStatus[] = [
  "new",
  "reviewed",
  "accepted",
  "rejected",
];

const SUGGESTION_UPDATE_STATUSES: AdminSuggestionStatus[] = [
  "new",
  "reviewed",
  "accepted",
  "rejected",
];

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function statusLabel(status: AdminSuggestionStatus): string {
  return status;
}

export default function AdminSuggestionManagement({
  onSuggestionsChanged,
}: AdminSuggestionManagementProps = {}) {
  const [suggestions, setSuggestions] = useState<AdminSuggestion[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedSuggestion, setSelectedSuggestion] =
    useState<AdminSuggestion | null>(null);
  const [statusDraft, setStatusDraft] =
    useState<AdminSuggestionStatus>("new");
  const [isSaving, setIsSaving] = useState(false);

  const refreshSuggestions = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      setSuggestions(await getAdminSuggestions());
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setListError(
          error instanceof Error
            ? error.message
            : "Could not load mix suggestions.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshSuggestions);
  }, [refreshSuggestions]);

  useEffect(() => {
    if (!selectedSuggestion) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSaving) {
        setSelectedSuggestion(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, selectedSuggestion]);

  const filteredSuggestions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return suggestions.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return [
        item.user_name ?? "",
        item.suggestion_type,
        item.title,
        item.artist ?? "",
        item.details,
        item.status,
        String(item.id),
        String(item.user),
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query);
    });
  }, [search, statusFilter, suggestions]);

  function openSuggestionDetails(suggestion: AdminSuggestion) {
    setSelectedSuggestion(suggestion);
    setStatusDraft(suggestion.status);
    setOperationError(null);
    setNotice(null);
  }

  async function saveSuggestionStatus() {
    if (!selectedSuggestion || statusDraft === selectedSuggestion.status) {
      return;
    }

    setIsSaving(true);
    setOperationError(null);
    setNotice(null);
    try {
      const updatedStatus = await updateAdminSuggestionStatus(
        selectedSuggestion.id,
        statusDraft,
      );
      setSuggestions((current) =>
        current.map((item) =>
          item.id === selectedSuggestion.id
            ? { ...item, status: updatedStatus }
            : item,
        ),
      );
      setSelectedSuggestion((current) =>
        current ? { ...current, status: updatedStatus } : current,
      );
      setStatusDraft(updatedStatus);
      setNotice("Suggestion status updated.");
      onSuggestionsChanged?.();
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : "Could not update suggestion status.",
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteSuggestion(suggestion: AdminSuggestion) {
    if (
      !window.confirm(
        `Delete suggestion “${suggestion.title}”? This cannot be undone.`,
      )
    ) {
      return;
    }

    setIsSaving(true);
    setOperationError(null);
    setNotice(null);
    try {
      await deleteAdminSuggestion(suggestion.id);
      if (selectedSuggestion?.id === suggestion.id) {
        setSelectedSuggestion(null);
      }
      setNotice(`“${suggestion.title}” was deleted.`);
      await refreshSuggestions();
      onSuggestionsChanged?.();
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : "Could not delete suggestion.",
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section
      className="suggestion-management"
      aria-labelledby="suggestion-management-title"
    >
      <div className="suggestion-management__heading">
        <div>
          <h2 id="suggestion-management-title">Mix Suggestions</h2>
          <p>Review customer mix suggestions and update their status.</p>
        </div>
        <button
          type="button"
          className="suggestion-management__button"
          onClick={() => void refreshSuggestions()}
          disabled={isLoading || isSaving}
        >
          {isLoading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {notice && !selectedSuggestion && (
        <p className="suggestion-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && !selectedSuggestion && (
        <p className="suggestion-management__error" role="alert">
          {operationError}
        </p>
      )}

      {isLoading && suggestions.length === 0 && (
        <p className="suggestion-management__loading" role="status">
          Loading mix suggestions…
        </p>
      )}

      {listError && (
        <div className="suggestion-management__error" role="alert">
          <p>Could not load suggestions: {listError}</p>
          <button
            type="button"
            className="suggestion-management__button"
            onClick={() => void refreshSuggestions()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      <div className="suggestion-management__filters">
        <label>
          Search suggestions
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Title, artist, customer, type…"
          />
        </label>
        <label>
          Status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            {SUGGESTION_FILTER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="suggestion-management__table-wrap">
        <table className="suggestion-management__table">
          <thead>
            <tr>
              <th scope="col">Customer</th>
              <th scope="col">Suggestion</th>
              <th scope="col">Type</th>
              <th scope="col">Status</th>
              <th scope="col">Submitted</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredSuggestions.map((suggestion) => (
              <tr key={suggestion.id}>
                <td data-label="Customer">
                  <strong>
                    {suggestion.user_name?.trim() || "Name unavailable"}
                  </strong>
                  <span>User ID: {suggestion.user}</span>
                </td>
                <td data-label="Suggestion">
                  <strong>{suggestion.title}</strong>
                  {suggestion.artist && <span>{suggestion.artist}</span>}
                </td>
                <td data-label="Type">{suggestion.suggestion_type}</td>
                <td data-label="Status">
                  <span
                    className={`suggestion-management__status suggestion-management__status--${suggestion.status}`}
                  >
                    {statusLabel(suggestion.status)}
                  </span>
                </td>
                <td data-label="Submitted">
                  {formatDateTime(suggestion.created_at)}
                </td>
                <td data-label="Details">
                  <button
                    type="button"
                    className="suggestion-management__button"
                    onClick={() => openSuggestionDetails(suggestion)}
                  >
                    View
                  </button>
                </td>
              </tr>
            ))}
            {!isLoading && !listError && filteredSuggestions.length === 0 && (
              <tr>
                <td colSpan={6} className="suggestion-management__empty">
                  {suggestions.length === 0
                    ? "No mix suggestions yet."
                    : "No suggestions match the current search and status filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selectedSuggestion && (
        <div
          className="suggestion-details__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) {
              setSelectedSuggestion(null);
            }
          }}
        >
          <section
            className="suggestion-details"
            role="dialog"
            aria-modal="true"
            aria-labelledby="suggestion-details-title"
          >
            <div className="suggestion-details__heading">
              <h3 id="suggestion-details-title">Suggestion details</h3>
              <button
                type="button"
                className="suggestion-management__button"
                onClick={() => setSelectedSuggestion(null)}
                aria-label="Close suggestion details"
                disabled={isSaving}
              >
                Close
              </button>
            </div>

            {operationError && (
              <p className="suggestion-management__error" role="alert">
                {operationError}
              </p>
            )}
            {notice && (
              <p className="suggestion-management__notice" role="status">
                {notice}
              </p>
            )}

            <dl className="suggestion-details__grid">
              <dt>Customer</dt>
              <dd>
                {selectedSuggestion.user_name?.trim() || "Name unavailable"}
              </dd>
              <dt>User ID</dt>
              <dd>{selectedSuggestion.user}</dd>
              <dt>Title</dt>
              <dd>{selectedSuggestion.title}</dd>
              <dt>Artist</dt>
              <dd>{selectedSuggestion.artist?.trim() || "Not provided"}</dd>
              <dt>Type</dt>
              <dd>{selectedSuggestion.suggestion_type}</dd>
              <dt>Status</dt>
              <dd>
                <span
                  className={`suggestion-management__status suggestion-management__status--${selectedSuggestion.status}`}
                >
                  {statusLabel(selectedSuggestion.status)}
                </span>
              </dd>
              <dt>Submitted</dt>
              <dd>{formatDateTime(selectedSuggestion.created_at)}</dd>
            </dl>

            <div className="suggestion-details__body">
              <h4>Details</h4>
              <p>{selectedSuggestion.details}</p>
            </div>

            <div className="suggestion-details__status-edit">
              <label>
                Update status
                <select
                  value={statusDraft}
                  onChange={(event) => {
                    const status = SUGGESTION_UPDATE_STATUSES.find(
                      (candidate) => candidate === event.target.value,
                    );
                    if (status) {
                      setStatusDraft(status);
                    }
                  }}
                  disabled={isSaving}
                >
                  {SUGGESTION_UPDATE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel(status)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="suggestion-management__button suggestion-management__button--primary"
                onClick={() => void saveSuggestionStatus()}
                disabled={
                  isSaving || statusDraft === selectedSuggestion.status
                }
              >
                {isSaving ? "Saving…" : "Save status"}
              </button>
              <button
                type="button"
                className="suggestion-management__button suggestion-management__button--danger"
                onClick={() => void handleDeleteSuggestion(selectedSuggestion)}
                disabled={isSaving}
              >
                Delete
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
