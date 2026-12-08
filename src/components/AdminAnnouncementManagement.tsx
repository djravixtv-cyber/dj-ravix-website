import { useRef, useState, type FormEvent } from "react";
import { DjangoApiError, publishAdminAnnouncement } from "../lib/djangoAuth";
import "./AdminAnnouncementManagement.css";

const TITLE_MAX_LENGTH = 160;
const MESSAGE_MAX_LENGTH = 500;

function getErrorMessage(error: unknown): string {
  if (error instanceof DjangoApiError && error.status === 401) {
    return "Your owner session has expired. Please sign in again.";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Could not publish the announcement. Please try again.";
}

export default function AdminAnnouncementManagement() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const submissionInFlight = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionInFlight.current) {
      return;
    }

    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    setError(null);
    setNotice(null);

    if (!cleanTitle || !cleanMessage) {
      setError("Enter both a title and a message before publishing.");
      return;
    }
    if (
      cleanTitle.length > TITLE_MAX_LENGTH ||
      cleanMessage.length > MESSAGE_MAX_LENGTH
    ) {
      setError("The title or message exceeds its character limit.");
      return;
    }
    if (!confirmed) {
      setError("Confirm that you want to send this announcement to all active app users.");
      return;
    }

    submissionInFlight.current = true;
    setIsPublishing(true);
    try {
      const result = await publishAdminAnnouncement(cleanTitle, cleanMessage);
      setTitle("");
      setMessage("");
      setConfirmed(false);
      setNotice(
        result.recipient_count === 1
          ? "Announcement published to 1 active app user."
          : `Announcement published to ${result.recipient_count} active app users.`,
      );
    } catch (publishError) {
      setError(getErrorMessage(publishError));
    } finally {
      submissionInFlight.current = false;
      setIsPublishing(false);
    }
  }

  return (
    <section
      className="announcement-management"
      aria-labelledby="announcement-management-title"
    >
      <div className="announcement-management__heading">
        <div>
          <h2 id="announcement-management-title">Announcement Management</h2>
          <p>Share an important update with app users.</p>
        </div>
      </div>

      <div className="announcement-management__warning" role="note">
        Publishing sends this announcement immediately to all active app users.
        It appears in the app’s notification list; it does not send push
        notifications.
      </div>

      <form className="announcement-form" onSubmit={handleSubmit}>
        <label className="announcement-form__field">
          <span>Title</span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={TITLE_MAX_LENGTH}
            aria-describedby="announcement-title-count"
          />
          <span
            className="announcement-form__count"
            id="announcement-title-count"
          >
            {title.length}/{TITLE_MAX_LENGTH}
          </span>
        </label>

        <label className="announcement-form__field announcement-form__field--message">
          <span>Message</span>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={MESSAGE_MAX_LENGTH}
            rows={5}
            aria-describedby="announcement-message-count"
          />
          <span
            className="announcement-form__count"
            id="announcement-message-count"
          >
            {message.length}/{MESSAGE_MAX_LENGTH}
          </span>
        </label>

        <label className="announcement-form__confirm">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span>
            I understand this publishes immediately to all active app users.
          </span>
        </label>

        {notice && (
          <p className="announcement-management__notice" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="announcement-management__error" role="alert">
            {error}
          </p>
        )}

        <button
          className="announcement-management__button"
          type="submit"
          disabled={
            isPublishing ||
            !title.trim() ||
            !message.trim() ||
            !confirmed
          }
        >
          {isPublishing ? "Publishing…" : "Publish announcement"}
        </button>
      </form>
    </section>
  );
}
