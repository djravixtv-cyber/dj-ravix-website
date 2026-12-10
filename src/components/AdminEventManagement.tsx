import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  createAdminEvent,
  deleteAdminEvent,
  getAdminEvents,
  StaleDjangoSessionError,
  updateAdminEvent,
  type AdminEvent,
  type AdminEventStatus,
  type AdminEventWrite,
} from "../lib/djangoAuth";
import "./AdminEventManagement.css";

interface EventFormValues {
  title: string;
  description: string;
  eventDate: string;
  eventTime: string;
  location: string;
  status: AdminEventStatus;
}

interface AdminEventManagementProps {
  onEventsChanged?: () => void;
}

const EVENT_STATUSES: AdminEventStatus[] = ["draft", "published", "cancelled"];

const EMPTY_FORM: EventFormValues = {
  title: "",
  description: "",
  eventDate: "",
  eventTime: "",
  location: "",
  status: "draft",
};

function formatEventDate(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return value;
  }
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

function formatEventTime(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const match = value.match(/^(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : value;
}

export default function AdminEventManagement({
  onEventsChanged,
}: AdminEventManagementProps = {}) {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AdminEvent | null>(null);
  const [form, setForm] = useState<EventFormValues>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingEventId, setPendingEventId] = useState<number | null>(null);
  const [eventToDelete, setEventToDelete] = useState<AdminEvent | null>(null);

  const refreshEvents = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      setEvents(await getAdminEvents());
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setListError(
          error instanceof Error ? error.message : "Could not load events.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshEvents);
  }, [refreshEvents]);

  useEffect(() => {
    if (!eventToDelete) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && pendingEventId === null) {
        setEventToDelete(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [eventToDelete, pendingEventId]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return events.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return [
        item.title,
        item.location,
        item.description,
        item.event_date,
        item.status,
        String(item.id),
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query);
    });
  }, [events, search, statusFilter]);

  function openCreateForm() {
    setEditingEvent(null);
    setForm(EMPTY_FORM);
    setOperationError(null);
    setNotice(null);
    setIsFormOpen(true);
  }

  function openEditForm(item: AdminEvent) {
    setEditingEvent(item);
    setForm({
      title: item.title,
      description: item.description,
      eventDate: item.event_date,
      eventTime: formatEventTime(item.event_time) ?? "",
      location: item.location,
      status: item.status,
    });
    setOperationError(null);
    setNotice(null);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingEvent(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOperationError(null);
    setNotice(null);

    const title = form.title.trim();
    const location = form.location.trim();
    const description = form.description.trim();
    const eventDate = form.eventDate.trim();
    const eventTime = form.eventTime.trim();

    if (!title || !location || !description || !eventDate) {
      setOperationError(
        "Title, event date, location, and description are required.",
      );
      return;
    }
    if (title.length > 200 || location.length > 255) {
      setOperationError(
        "Title must be 200 characters or fewer and location 255 or fewer.",
      );
      return;
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
      Number.isNaN(Date.parse(`${eventDate}T00:00:00`))
    ) {
      setOperationError("Enter a valid event date (YYYY-MM-DD).");
      return;
    }
    if (eventTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(eventTime)) {
      setOperationError("Enter a valid 24-hour event time (HH:MM).");
      return;
    }

    const payload: AdminEventWrite = {
      title,
      description,
      event_date: eventDate,
      event_time: eventTime || null,
      location,
      status: form.status,
    };

    setIsSaving(true);
    try {
      if (editingEvent) {
        await updateAdminEvent(editingEvent.id, payload);
        setNotice(`“${title}” was updated.`);
      } else {
        await createAdminEvent(payload);
        setNotice(`“${title}” was created.`);
      }
      closeForm();
      await refreshEvents();
      onEventsChanged?.();
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error ? error.message : "Could not save this event.",
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePublishToggle(item: AdminEvent) {
    const nextStatus: AdminEventStatus =
      item.status === "published" ? "draft" : "published";
    setPendingEventId(item.id);
    setOperationError(null);
    setNotice(null);
    try {
      await updateAdminEvent(item.id, { status: nextStatus });
      setNotice(
        nextStatus === "published"
          ? `“${item.title}” is now published.`
          : `“${item.title}” was moved to drafts.`,
      );
      await refreshEvents();
      onEventsChanged?.();
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not update “${item.title}” status.`,
        );
      }
    } finally {
      setPendingEventId(null);
    }
  }

  async function confirmDelete() {
    if (!eventToDelete) {
      return;
    }

    const target = eventToDelete;
    setPendingEventId(target.id);
    setOperationError(null);
    setNotice(null);
    try {
      await deleteAdminEvent(target.id);
      if (editingEvent?.id === target.id) {
        closeForm();
      }
      setEventToDelete(null);
      setNotice(`“${target.title}” was deleted.`);
      await refreshEvents();
      onEventsChanged?.();
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not delete “${target.title}”.`,
        );
      }
    } finally {
      setPendingEventId(null);
    }
  }

  return (
    <section
      className="event-management"
      aria-labelledby="event-management-title"
    >
      <div className="event-management__heading">
        <div>
          <h2 id="event-management-title">Events Management</h2>
          <p>
            Create, edit, publish, unpublish, and manage DJ Ravix upcoming
            events.
          </p>
        </div>
        <div className="event-management__heading-actions">
          <button
            type="button"
            className="event-management__button"
            onClick={() => void refreshEvents()}
            disabled={isLoading || isSaving || pendingEventId !== null}
          >
            Refresh
          </button>
          <button
            type="button"
            className="event-management__button event-management__button--primary"
            onClick={openCreateForm}
            disabled={isSaving || pendingEventId !== null}
          >
            Add event
          </button>
        </div>
      </div>

      {notice && (
        <p className="event-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && (
        <p className="event-management__error" role="alert">
          {operationError}
        </p>
      )}

      {isFormOpen && (
        <form
          className="event-form"
          onSubmit={(event) => void handleSave(event)}
        >
          <h3>{editingEvent ? "Edit event" : "Create an event"}</h3>
          <div className="event-form__grid">
            <label>
              Title
              <input
                type="text"
                value={form.title}
                maxLength={200}
                required
                placeholder="e.g. Neon Vibes Festival"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Location
              <input
                type="text"
                value={form.location}
                maxLength={255}
                required
                placeholder="e.g. Nairobi, Kenya"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Event date
              <input
                type="date"
                value={form.eventDate}
                required
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    eventDate: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Event time (optional)
              <input
                type="time"
                value={form.eventTime}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    eventTime: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Publication status
              <select
                value={form.status}
                onChange={(event) => {
                  const status = EVENT_STATUSES.find(
                    (candidate) => candidate === event.target.value,
                  );
                  if (status) {
                    setForm((current) => ({ ...current, status }));
                  }
                }}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label className="event-form__wide">
              Description
              <textarea
                rows={4}
                value={form.description}
                required
                placeholder="Describe the event lineup, venue details, or ticket info…"
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </label>
          </div>
          <div className="event-form__actions">
            <button
              type="submit"
              className="event-management__button event-management__button--primary"
              disabled={isSaving}
            >
              {isSaving
                ? "Saving…"
                : editingEvent
                  ? "Save changes"
                  : "Create event"}
            </button>
            <button
              type="button"
              className="event-management__button"
              onClick={closeForm}
              disabled={isSaving}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="event-management__filters">
        <label>
          Search events
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Title, location, date, description…"
          />
        </label>
        <label>
          Status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
      </div>

      {isLoading && (
        <p className="event-management__loading" role="status">
          Loading events…
        </p>
      )}
      {listError && (
        <div className="event-management__error" role="alert">
          <p>Could not load events: {listError}</p>
          <button
            type="button"
            className="event-management__button"
            onClick={() => void refreshEvents()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !listError && (
        <div className="event-management__table-wrap">
          <table className="event-management__table">
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Date &amp; time</th>
                <th scope="col">Location</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.map((item) => {
                const busy = pendingEventId === item.id || isSaving;
                const formattedTime = formatEventTime(item.event_time);
                return (
                  <tr key={item.id}>
                    <td data-label="Event">
                      <div className="event-management__title-cell">
                        {item.artwork_url && (
                          <img
                            className="event-management__artwork"
                            src={item.artwork_url}
                            alt={`${item.title} artwork`}
                            loading="lazy"
                          />
                        )}
                        <div>
                          <strong>{item.title}</strong>
                          <span className="event-management__description">
                            {item.description}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Date & time">
                      <span>{formatEventDate(item.event_date)}</span>
                      {formattedTime && (
                        <span className="event-management__time">
                          {formattedTime}
                        </span>
                      )}
                    </td>
                    <td data-label="Location">{item.location}</td>
                    <td data-label="Status">
                      <span
                        className={`event-management__status event-management__status--${item.status}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <div className="event-management__row-actions">
                        <button
                          type="button"
                          className="event-management__button"
                          onClick={() => openEditForm(item)}
                          disabled={busy || pendingEventId !== null}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="event-management__button"
                          onClick={() => void handlePublishToggle(item)}
                          disabled={busy || pendingEventId !== null}
                        >
                          {item.status === "published"
                            ? "Unpublish"
                            : "Publish"}
                        </button>
                        <button
                          type="button"
                          className="event-management__button event-management__button--danger"
                          onClick={() => setEventToDelete(item)}
                          disabled={busy || pendingEventId !== null}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredEvents.length === 0 && (
                <tr>
                  <td className="event-management__empty" colSpan={5}>
                    {events.length === 0
                      ? "No events have been created yet."
                      : "No events match your search and status filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {eventToDelete && (
        <div
          className="event-delete-dialog__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && pendingEventId === null) {
              setEventToDelete(null);
            }
          }}
        >
          <section
            className="event-delete-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-delete-dialog-title"
          >
            <div className="event-delete-dialog__heading">
              <h3 id="event-delete-dialog-title">Delete event</h3>
              <button
                type="button"
                className="event-management__button"
                onClick={() => setEventToDelete(null)}
                disabled={pendingEventId !== null}
                aria-label="Cancel event deletion"
              >
                Close
              </button>
            </div>
            <p className="event-delete-dialog__message">
              Are you sure you want to permanently delete{" "}
              <strong>“{eventToDelete.title}”</strong>? This action cannot be
              undone.
            </p>
            <p className="event-delete-dialog__meta">
              {formatEventDate(eventToDelete.event_date)} ·{" "}
              {eventToDelete.location}
            </p>
            <div className="event-delete-dialog__actions">
              <button
                type="button"
                className="event-management__button"
                onClick={() => setEventToDelete(null)}
                disabled={pendingEventId !== null}
              >
                Cancel
              </button>
              <button
                type="button"
                className="event-management__button event-management__button--danger-solid"
                onClick={() => void confirmDelete()}
                disabled={pendingEventId !== null}
              >
                {pendingEventId === eventToDelete.id
                  ? "Deleting…"
                  : "Delete event"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
