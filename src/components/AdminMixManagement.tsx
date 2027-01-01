import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  createAdminMix,
  deleteAdminMix,
  getAdminMixes,
  updateAdminMix,
  uploadAdminMixArtwork,
  uploadAdminMixAudio,
  type AdminMix,
  type AdminMixWrite,
} from "../lib/djangoAuth";
import "./AdminMixManagement.css";

interface MixFormValues {
  title: string;
  category: string;
  description: string;
  durationSeconds: string;
  status: "draft" | "published";
}

interface AdminMixManagementProps {
  onMixesChanged?: () => void;
}

const EMPTY_FORM: MixFormValues = {
  title: "",
  category: "",
  description: "",
  durationSeconds: "",
  status: "draft",
};

function formatUploadDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

export default function AdminMixManagement({
  onMixesChanged,
}: AdminMixManagementProps = {}) {
  const [mixes, setMixes] = useState<AdminMix[]>([]);
  const [search, setSearch] = useState("");
  const [mixStatusFilter, setMixStatusFilter] = useState<"all" | "draft" | "published">("all");
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMix, setEditingMix] = useState<AdminMix | null>(null);
  const [form, setForm] = useState<MixFormValues>(EMPTY_FORM);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingMixId, setPendingMixId] = useState<number | null>(null);

  const refreshMixes = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      setMixes(await getAdminMixes());
    } catch (error) {
      setListError(
        error instanceof Error ? error.message : "Could not load mixes.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshMixes);
  }, [refreshMixes]);

  const filteredMixes = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return mixes.filter((mix) => {
      const matchesStatus = mixStatusFilter === "all" || mix.status === mixStatusFilter;
      const matchesSearch = !query || [mix.title, mix.category, mix.description ?? "", mix.status, String(mix.id)]
        .join(" ").toLocaleLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [mixes, search, mixStatusFilter]);

  function openCreateForm() {
    setEditingMix(null);
    setForm(EMPTY_FORM);
    setAudioFile(null);
    setArtworkFile(null);
    setOperationError(null);
    setNotice(null);
    setIsFormOpen(true);
  }

  function openEditForm(mix: AdminMix) {
    setEditingMix(mix);
    setForm({
      title: mix.title,
      category: mix.category,
      description: mix.description ?? "",
      durationSeconds:
        mix.duration_seconds === null ? "" : String(mix.duration_seconds),
      status: mix.status,
    });
    setAudioFile(null);
    setArtworkFile(null);
    setOperationError(null);
    setNotice(null);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingMix(null);
    setAudioFile(null);
    setArtworkFile(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOperationError(null);
    setNotice(null);

    const title = form.title.trim();
    const category = form.category.trim();
    if (!title || !category) {
      setOperationError("Title and genre are required.");
      return;
    }
    if (title.length > 200 || category.length > 50) {
      setOperationError("Title must be 200 characters or fewer and genre 50 or fewer.");
      return;
    }
    const durationSeconds = form.durationSeconds
      ? Number(form.durationSeconds)
      : null;
    if (
      durationSeconds !== null &&
      (!Number.isInteger(durationSeconds) || durationSeconds < 0)
    ) {
      setOperationError("Duration must be a whole number of seconds.");
      return;
    }
    if (!editingMix && !audioFile) {
      setOperationError("Select an audio file to upload this mix.");
      return;
    }

    setIsSaving(true);
    try {
      const audioPath = audioFile
        ? await uploadAdminMixAudio(audioFile)
        : editingMix?.audio_path;
      if (!audioPath) {
        throw new Error("An audio file is required for this mix.");
      }

      const artworkPath = artworkFile
        ? await uploadAdminMixArtwork(artworkFile)
        : editingMix?.artwork_path;
      const mixData: AdminMixWrite = {
        title,
        category,
        description: form.description.trim(),
        duration_seconds: durationSeconds,
        status: form.status,
      };

      if (editingMix) {
        if (audioFile) {
          mixData.audio_path = audioPath;
        }
        if (artworkFile) {
          mixData.artwork_path = artworkPath ?? null;
        }
        await updateAdminMix(editingMix.id, mixData);
        setNotice(`“${title}” was updated.`);
      } else {
        await createAdminMix({
          ...mixData,
          audio_path: audioPath,
          artwork_path: artworkPath ?? null,
        });
        setNotice(`“${title}” was uploaded.`);
      }

      closeForm();
      await refreshMixes();
      onMixesChanged?.();
    } catch (error) {
      setOperationError(
        error instanceof Error ? error.message : "Could not save this mix.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleStatusToggle(mix: AdminMix) {
    setPendingMixId(mix.id);
    setOperationError(null);
    setNotice(null);
    const status = mix.status === "published" ? "draft" : "published";
    try {
      await updateAdminMix(mix.id, { status });
      setNotice(`“${mix.title}” is now ${status}.`);
      await refreshMixes();
      onMixesChanged?.();
    } catch (error) {
      setOperationError(
        error instanceof Error
          ? error.message
          : `Could not change “${mix.title}” status.`,
      );
    } finally {
      setPendingMixId(null);
    }
  }

  async function handleDelete(mix: AdminMix) {
    if (
      !window.confirm(
        `Delete “${mix.title}”? This cannot be undone.`,
      )
    ) {
      return;
    }

    setPendingMixId(mix.id);
    setOperationError(null);
    setNotice(null);
    try {
      await deleteAdminMix(mix.id);
      setNotice(`“${mix.title}” was deleted.`);
      await refreshMixes();
      onMixesChanged?.();
    } catch (error) {
      setOperationError(
        error instanceof Error ? error.message : `Could not delete “${mix.title}”.`,
      );
    } finally {
      setPendingMixId(null);
    }
  }

  return (
    <section className="mix-management" aria-labelledby="mix-management-title">
      <div className="mix-management__heading">
        <div>
          <h2 id="mix-management-title">Mix Management</h2>
          <p>
            Manage mixes through the DJ RAVIX HUB owner API. DJ name is not
            available in the current mix API.
          </p>
        </div>
        <div className="mix-management__heading-actions">
          <button
            type="button"
            className="mix-management__button"
            onClick={() => void refreshMixes()}
            disabled={isLoading || isSaving || pendingMixId !== null}
          >
            Refresh
          </button>
          <button
            type="button"
            className="mix-management__button mix-management__button--primary"
            onClick={openCreateForm}
            disabled={isSaving || pendingMixId !== null}
          >
            Add mix
          </button>
        </div>
      </div>

      {notice && (
        <p className="mix-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && (
        <p className="mix-management__error" role="alert">
          {operationError}
        </p>
      )}

      {isFormOpen && (
        <form className="mix-form" onSubmit={(event) => void handleSave(event)}>
          <h3>{editingMix ? "Edit mix" : "Upload a mix"}</h3>
          <div className="mix-form__grid">
            <label>
              Title
              <input
                type="text"
                value={form.title}
                maxLength={200}
                required
                onChange={(event) =>
                  setForm((current) => ({ ...current, title: event.target.value }))
                }
              />
            </label>
            <label>
              Genre
              <input
                type="text"
                value={form.category}
                maxLength={50}
                required
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    category: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Duration (seconds)
              <input
                type="number"
                min="0"
                step="1"
                value={form.durationSeconds}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    durationSeconds: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Publication status
              <select
                value={form.status}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    status:
                      event.target.value === "published"
                        ? "published"
                        : "draft",
                  }))
                }
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </label>
            <label className="mix-form__wide">
              Description
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
            </label>
            <label className="mix-form__wide">
              Audio file {editingMix && "(optional — keep current audio if blank)"}
              <input
                type="file"
                accept="audio/*"
                required={!editingMix}
                onChange={(event) =>
                  setAudioFile(event.target.files?.[0] ?? null)
                }
              />
            </label>
            <label className="mix-form__wide">
              Artwork {editingMix && "(optional — keep current artwork if blank)"}
              <input
                type="file"
                accept="image/*"
                onChange={(event) =>
                  setArtworkFile(event.target.files?.[0] ?? null)
                }
              />
            </label>
          </div>
          <div className="mix-form__actions">
            <button
              type="submit"
              className="mix-management__button mix-management__button--primary"
              disabled={isSaving}
            >
              {isSaving
                ? "Uploading and saving…"
                : editingMix
                  ? "Save changes"
                  : "Upload mix"}
            </button>
            <button
              type="button"
              className="mix-management__button"
              onClick={closeForm}
              disabled={isSaving}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mix-management__filters" aria-label="Filter mixes by status">
        {(["all", "draft", "published"] as const).map((status) => (
          <button key={status} type="button"
            className={`mix-management__filter${mixStatusFilter === status ? " mix-management__filter--active" : ""}`}
            aria-pressed={mixStatusFilter === status}
            onClick={() => setMixStatusFilter(status)}>
            {status === "all" ? "All" : status === "draft" ? "Drafts" : "Published"}
            <span>{status === "all" ? mixes.length : mixes.filter((mix) => mix.status === status).length}</span>
          </button>
        ))}
      </div>
      <label className="mix-management__search">
        Search mixes
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search title, genre, status…"
        />
      </label>

      {isLoading && (
        <p className="mix-management__loading" role="status">
          Loading mixes…
        </p>
      )}
      {listError && (
        <div className="mix-management__error" role="alert">
          <p>Could not load mixes: {listError}</p>
          <button
            type="button"
            className="mix-management__button"
            onClick={() => void refreshMixes()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !listError && (
        <div className="mix-management__table-wrap">
          <table className="mix-management__table">
            <thead>
              <tr>
                <th scope="col">Artwork</th>
                <th scope="col">Title</th>
                <th scope="col">DJ</th>
                <th scope="col">Genre</th>
                <th scope="col">Status</th>
                <th scope="col">Uploaded</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMixes.map((mix) => {
                const busy = pendingMixId === mix.id || isSaving;
                return (
                  <tr key={mix.id}>
                    <td data-label="Artwork">
                      {mix.artwork_url ? (
                        <img
                          className="mix-management__artwork"
                          src={mix.artwork_url}
                          alt={`${mix.title} artwork`}
                          loading="lazy"
                        />
                      ) : (
                        <span className="mix-management__no-artwork">
                          No artwork
                        </span>
                      )}
                    </td>
                    <td data-label="Title">
                      <strong>{mix.title}</strong>
                      {mix.description && (
                        <span className="mix-management__description">
                          {mix.description}
                        </span>
                      )}
                    </td>
                    <td data-label="DJ">Not provided</td>
                    <td data-label="Genre">{mix.category}</td>
                    <td data-label="Status">
                      <span
                        className={`mix-management__status mix-management__status--${mix.status}`}
                      >
                        {mix.status}
                      </span>
                    </td>
                    <td data-label="Uploaded">
                      {formatUploadDate(mix.created_at)}
                    </td>
                    <td data-label="Actions">
                      <div className="mix-management__row-actions">
                        <button
                          type="button"
                          className="mix-management__button"
                          onClick={() => openEditForm(mix)}
                          disabled={busy || pendingMixId !== null}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="mix-management__button"
                          onClick={() => void handleStatusToggle(mix)}
                          disabled={busy || pendingMixId !== null}
                        >
                          {mix.status === "published" ? "Unpublish" : "Publish"}
                        </button>
                        <button
                          type="button"
                          className="mix-management__button mix-management__button--danger"
                          onClick={() => void handleDelete(mix)}
                          disabled={busy || pendingMixId !== null}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredMixes.length === 0 && (
                <tr>
                  <td className="mix-management__empty" colSpan={7}>
                    {mixes.length === 0
                      ? "No mixes have been uploaded yet."
                      : "No mixes match your search."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
