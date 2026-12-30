import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Link2,
  RefreshCw,
  Save,
  Share2,
  Unlink,
} from "lucide-react";
import {
  createAdminSocialStats,
  disconnectSocialAccount,
  getAdminSocialStats,
  getSocialConnectionStatus,
  StaleDjangoSessionError,
  startSocialConnection,
  syncSocialStatistics,
  type OAuthSocialPlatform,
  type SocialConnectionStatus,
  type SocialPlatform,
  type SocialStatsSnapshot,
} from "../lib/djangoAuth";
import "./AdminSocialMediaManagement.css";

interface PlatformMeta {
  key: SocialPlatform;
  label: string;
  supportsOAuth: boolean;
}

const PLATFORMS: readonly PlatformMeta[] = [
  { key: "instagram", label: "Instagram", supportsOAuth: false },
  { key: "tiktok", label: "TikTok", supportsOAuth: true },
  { key: "facebook", label: "Facebook", supportsOAuth: true },
  { key: "youtube", label: "YouTube", supportsOAuth: true },
];

const OAUTH_PROVIDERS: readonly OAuthSocialPlatform[] = [
  "tiktok",
  "facebook",
  "youtube",
];

const STAT_FIELDS = [
  { key: "followers", label: "Followers" },
  { key: "views", label: "Views" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "posts", label: "Posts" },
] as const;

type StatFieldKey = (typeof STAT_FIELDS)[number]["key"];
type FormValues = Record<StatFieldKey, string>;

const EMPTY_FORM: FormValues = {
  followers: "",
  views: "",
  likes: "",
  comments: "",
  posts: "",
};

function isOAuthPlatform(platform: SocialPlatform): platform is OAuthSocialPlatform {
  return platform === "youtube" || platform === "tiktok" || platform === "facebook";
}

function formatNumber(value: number): string {
  return value.toLocaleString();
}

function formatDateTime(value: string | null): string {
  if (!value) {
    return "Never";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function snapshotToForm(snapshot: SocialStatsSnapshot): FormValues {
  return {
    followers: String(snapshot.followers),
    views: String(snapshot.views),
    likes: String(snapshot.likes),
    comments: String(snapshot.comments),
    posts: String(snapshot.posts),
  };
}

export default function AdminSocialMediaManagement() {
  const [snapshots, setSnapshots] = useState<SocialStatsSnapshot[]>([]);
  const [selectedPlatform, setSelectedPlatform] =
    useState<SocialPlatform>("instagram");
  const [historyFilter, setHistoryFilter] = useState<"all" | SocialPlatform>("all");
  const [forms, setForms] = useState<Record<SocialPlatform, FormValues>>({
    instagram: { ...EMPTY_FORM },
    tiktok: { ...EMPTY_FORM },
    facebook: { ...EMPTY_FORM },
    youtube: { ...EMPTY_FORM },
  });
  const [connections, setConnections] = useState<
    Record<OAuthSocialPlatform, SocialConnectionStatus>
  >({
    youtube: {
      connected: false,
      account_id: null,
      account_name: null,
      connected_at: null,
      last_synced_at: null,
      last_sync_error: null,
      scopes: null,
    },
    tiktok: {
      connected: false,
      account_id: null,
      account_name: null,
      connected_at: null,
      last_synced_at: null,
      last_sync_error: null,
      scopes: null,
    },
    facebook: {
      connected: false,
      account_id: null,
      account_name: null,
      connected_at: null,
      last_synced_at: null,
      last_sync_error: null,
      scopes: null,
    },
  });

  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSavingSnapshot, setIsSavingSnapshot] = useState(false);
  const [busyProvider, setBusyProvider] = useState<OAuthSocialPlatform | null>(
    null,
  );
  const oauthPollRef = useRef<number | null>(null);

  const stopOAuthPolling = useCallback(() => {
    if (oauthPollRef.current !== null) {
      window.clearInterval(oauthPollRef.current);
      oauthPollRef.current = null;
    }
  }, []);

  useEffect(() => stopOAuthPolling, [stopOAuthPolling]);

  const refreshConnectionStatuses = useCallback(async () => {
    const results = await Promise.allSettled(
      OAUTH_PROVIDERS.map(async (provider) => ({
        provider,
        status: await getSocialConnectionStatus(provider),
      })),
    );

    setConnections((current) => {
      const next = { ...current };
      for (const result of results) {
        if (result.status === "fulfilled") {
          next[result.value.provider] = result.value.status;
        }
      }
      return next;
    });
  }, []);

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      const [records] = await Promise.all([
        getAdminSocialStats(),
        refreshConnectionStatuses(),
      ]);
      const sorted = [...records].sort(
        (a, b) =>
          new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime(),
      );
      setSnapshots(sorted);
      setForms((current) => {
        const next = { ...current };
        for (const platform of PLATFORMS) {
          const latest = sorted.find((item) => item.platform === platform.key);
          if (latest) {
            next[platform.key] = snapshotToForm(latest);
          }
        }
        return next;
      });
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setListError(
          error instanceof Error
            ? error.message
            : "Could not load social media statistics.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [refreshConnectionStatuses]);

  useEffect(() => {
    void Promise.resolve().then(refreshAll);
  }, [refreshAll]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthStatus = params.get("status");
    const oauthPlatform = params.get("platform");
    const oauthMessage = params.get("message") ?? params.get("error");
    if (!oauthStatus && !oauthPlatform) {
      return;
    }

    if (oauthStatus === "success") {
      const successMessage =
        oauthMessage ||
        `${oauthPlatform ? oauthPlatform.toUpperCase() : "Social"} account connected.`;
      window.setTimeout(() => setNotice(successMessage), 0);
      void Promise.resolve().then(refreshAll);
    } else if (oauthStatus === "error") {
      const errorMessage =
        oauthMessage || "Social account OAuth connection failed.";
      window.setTimeout(() => setOperationError(errorMessage), 0);
    }

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }, [refreshAll]);

  const snapshotsByPlatform = useMemo(() => {
    const grouped: Record<SocialPlatform, SocialStatsSnapshot[]> = {
      instagram: [],
      tiktok: [],
      facebook: [],
      youtube: [],
    };
    for (const item of snapshots) {
      grouped[item.platform].push(item);
    }
    return grouped;
  }, [snapshots]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === "all") {
      return snapshots;
    }
    return snapshotsByPlatform[historyFilter];
  }, [historyFilter, snapshots, snapshotsByPlatform]);

  function updateFormField(
    platform: SocialPlatform,
    field: StatFieldKey,
    value: string,
  ) {
    if (value && !/^\d*$/.test(value)) {
      return;
    }
    setForms((current) => ({
      ...current,
      [platform]: {
        ...current[platform],
        [field]: value,
      },
    }));
  }

  async function handleSaveSnapshot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentValues = forms[selectedPlatform];
    const payload = {
      followers: Number(currentValues.followers || 0),
      views: Number(currentValues.views || 0),
      likes: Number(currentValues.likes || 0),
      comments: Number(currentValues.comments || 0),
      posts: Number(currentValues.posts || 0),
    };

    if (
      Object.values(payload).some(
        (val) => !Number.isSafeInteger(val) || val < 0,
      )
    ) {
      setOperationError("Enter valid non-negative whole numbers.");
      return;
    }

    setIsSavingSnapshot(true);
    setOperationError(null);
    setNotice(null);
    try {
      await createAdminSocialStats({
        platform: selectedPlatform,
        ...payload,
      });
      await refreshAll();
      setNotice(
        `Saved ${
          PLATFORMS.find((p) => p.key === selectedPlatform)?.label ??
          selectedPlatform
        } statistics snapshot.`,
      );
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : "Could not save social media snapshot.",
        );
      }
    } finally {
      setIsSavingSnapshot(false);
    }
  }

  async function finalizeOAuthCheck(provider: OAuthSocialPlatform) {
    try {
      const status = await getSocialConnectionStatus(provider);
      setConnections((current) => ({ ...current, [provider]: status }));
      if (status.connected) {
        setNotice(
          `Connected to ${
            status.account_name || `${provider.toUpperCase()} account`
          }.`,
        );
        await refreshAll();
      } else {
        setOperationError(
          `${provider.toUpperCase()} authorization window closed before connection was confirmed.`,
        );
      }
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not verify ${provider} connection status.`,
        );
      }
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleConnect(provider: OAuthSocialPlatform) {
    stopOAuthPolling();
    setBusyProvider(provider);
    setOperationError(null);
    setNotice(null);
    try {
      const { authorization_url } = await startSocialConnection(provider);
      const popup = window.open(
        authorization_url,
        `dj-ravix-oauth-${provider}`,
        "width=620,height=740,scrollbars=yes,resizable=yes",
      );
      if (!popup) {
        setBusyProvider(null);
        setOperationError(
          "Popup blocked by your browser. Please allow popups for this site and try again.",
        );
        return;
      }

      let elapsedChecks = 0;
      oauthPollRef.current = window.setInterval(() => {
        elapsedChecks += 1;
        const timedOut = elapsedChecks >= 500;
        if (popup.closed || timedOut) {
          stopOAuthPolling();
          void finalizeOAuthCheck(provider);
        }
      }, 600);
    } catch (error) {
      setBusyProvider(null);
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not start ${provider} connection.`,
        );
      }
    }
  }

  async function handleSync(provider: OAuthSocialPlatform) {
    setBusyProvider(provider);
    setOperationError(null);
    setNotice(null);
    try {
      const result = await syncSocialStatistics(provider);
      await refreshAll();
      setNotice(result.detail);
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not sync ${provider} statistics.`,
        );
      }
    } finally {
      setBusyProvider(null);
    }
  }

  async function handleDisconnect(provider: OAuthSocialPlatform) {
    const label =
      PLATFORMS.find((item) => item.key === provider)?.label ?? provider;
    if (
      !window.confirm(
        `Disconnect ${label}? Automatic syncing will stop, but existing snapshot history will remain.`,
      )
    ) {
      return;
    }

    setBusyProvider(provider);
    setOperationError(null);
    setNotice(null);
    try {
      await disconnectSocialAccount(provider);
      const status = await getSocialConnectionStatus(provider);
      setConnections((current) => ({ ...current, [provider]: status }));
      setNotice(`${label} account disconnected.`);
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not disconnect ${label}.`,
        );
      }
    } finally {
      setBusyProvider(null);
    }
  }

  return (
    <section
      className="social-management"
      aria-labelledby="social-management-title"
    >
      <div className="social-management__heading">
        <div>
          <h2 id="social-management-title">Social Media Management</h2>
          <p>
            Track Instagram, TikTok, Facebook, and YouTube statistics, connect
            OAuth accounts, and record manual snapshots.
          </p>
        </div>
        <button
          type="button"
          className="social-management__button"
          onClick={() => void refreshAll()}
          disabled={isLoading || busyProvider !== null || isSavingSnapshot}
        >
          <RefreshCw size={15} aria-hidden />
          <span>{isLoading ? "Refreshingâ€¦" : "Refresh"}</span>
        </button>
      </div>

      {notice && (
        <p className="social-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && (
        <p className="social-management__error" role="alert">
          {operationError}
        </p>
      )}

      {isLoading && snapshots.length === 0 && (
        <p className="social-management__loading" role="status">
          Loading social media statisticsâ€¦
        </p>
      )}

      {listError && (
        <div className="social-management__error" role="alert">
          <p>Could not load social media statistics: {listError}</p>
          <button
            type="button"
            className="social-management__button"
            onClick={() => void refreshAll()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      <div className="social-management__cards">
        {PLATFORMS.map((platform) => {
          const platformSnapshots = snapshotsByPlatform[platform.key];
          const latest = platformSnapshots[0] ?? null;
          const previous = platformSnapshots[1] ?? null;
          const followerGrowth =
            latest && previous ? latest.followers - previous.followers : null;
          const engagement = latest ? latest.likes + latest.comments : null;
          const oauthProvider = isOAuthPlatform(platform.key)
            ? platform.key
            : null;
          const oauthStatus = oauthProvider ? connections[oauthProvider] : null;
          const isBusy = busyProvider === platform.key;

          return (
            <article
              key={platform.key}
              className={`social-card ${
                selectedPlatform === platform.key ? "social-card--selected" : ""
              }`}
            >
              <div className="social-card__header">
                <div className="social-card__title-wrap">
                  <Share2 size={17} aria-hidden />
                  <h3>{platform.label}</h3>
                </div>
                {oauthStatus ? (
                  <span
                    className={`social-card__conn ${
                      oauthStatus.connected
                        ? "social-card__conn--connected"
                        : "social-card__conn--disconnected"
                    }`}
                  >
                    {oauthStatus.connected ? "Connected" : "Not connected"}
                  </span>
                ) : (
                  <span className="social-card__conn social-card__conn--manual">
                    Manual snapshots
                  </span>
                )}
              </div>

              {oauthStatus?.connected && oauthStatus.account_name && (
                <p className="social-card__account">
                  Account: <strong>{oauthStatus.account_name}</strong>
                </p>
              )}

              {latest ? (
                <div className="social-card__metrics">
                  <div>
                    <span>Followers</span>
                    <strong>{formatNumber(latest.followers)}</strong>
                  </div>
                  <div>
                    <span>Views</span>
                    <strong>{formatNumber(latest.views)}</strong>
                  </div>
                  <div>
                    <span>Engagement</span>
                    <strong>
                      {engagement !== null ? formatNumber(engagement) : "â€”"}
                    </strong>
                  </div>
                  <div>
                    <span>Growth</span>
                    <strong>
                      {followerGrowth === null
                        ? "Needs 2+ snapshots"
                        : `${followerGrowth >= 0 ? "+" : ""}${formatNumber(
                            followerGrowth,
                          )}`}
                    </strong>
                  </div>
                </div>
              ) : (
                <p className="social-card__empty">
                  No statistics snapshot recorded yet.
                </p>
              )}

              {oauthStatus?.last_synced_at && (
                <p className="social-card__meta">
                  Last synced: {formatDateTime(oauthStatus.last_synced_at)}
                </p>
              )}
              {oauthStatus?.last_sync_error && (
                <p className="social-card__sync-error" role="alert">
                  Last sync error: {oauthStatus.last_sync_error}
                </p>
              )}

              <div className="social-card__actions">
                <button
                  type="button"
                  className="social-management__button"
                  onClick={() => setSelectedPlatform(platform.key)}
                >
                  Record Snapshot
                </button>

                {oauthProvider && oauthStatus && (
                  <>
                    {!oauthStatus.connected ? (
                      <button
                        type="button"
                        className="social-management__button social-management__button--primary"
                        onClick={() => void handleConnect(oauthProvider)}
                        disabled={isBusy || busyProvider !== null}
                      >
                        <Link2 size={14} aria-hidden />
                        <span>{isBusy ? "Connectingâ€¦" : "Connect"}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="social-management__button social-management__button--primary"
                          onClick={() => void handleSync(oauthProvider)}
                          disabled={isBusy || busyProvider !== null}
                        >
                          <RefreshCw size={14} aria-hidden />
                          <span>{isBusy ? "Syncingâ€¦" : "Sync"}</span>
                        </button>
                        <button
                          type="button"
                          className="social-management__button social-management__button--danger"
                          onClick={() => void handleDisconnect(oauthProvider)}
                          disabled={isBusy || busyProvider !== null}
                        >
                          <Unlink size={14} aria-hidden />
                          <span>Disconnect</span>
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <form
        className="social-form"
        onSubmit={(event) => void handleSaveSnapshot(event)}
      >
        <div className="social-form__header">
          <div>
            <h3>Add Manual Statistics Snapshot</h3>
            <p>
              Record a new follower, view, and engagement snapshot for any
              platform.
            </p>
          </div>
          <label className="social-form__platform">
            Platform
            <select
              value={selectedPlatform}
              onChange={(event) =>
                setSelectedPlatform(event.target.value as SocialPlatform)
              }
              disabled={isSavingSnapshot}
            >
              {PLATFORMS.map((platform) => (
                <option key={platform.key} value={platform.key}>
                  {platform.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="social-form__fields">
          {STAT_FIELDS.map((field) => (
            <label key={field.key}>
              {field.label}
              <input
                type="text"
                inputMode="numeric"
                value={forms[selectedPlatform][field.key]}
                onChange={(event) =>
                  updateFormField(
                    selectedPlatform,
                    field.key,
                    event.target.value,
                  )
                }
                placeholder="0"
                disabled={isSavingSnapshot}
              />
            </label>
          ))}
        </div>

        <div className="social-form__footer">
          <button
            type="submit"
            className="social-management__button social-management__button--primary"
            disabled={isSavingSnapshot}
          >
            <Save size={15} aria-hidden />
            <span>{isSavingSnapshot ? "Savingâ€¦" : "Save Snapshot"}</span>
          </button>
        </div>
      </form>

      <div className="social-history">
        <div className="social-history__header">
          <h3>Snapshot History</h3>
          <label>
            Filter platform
            <select
              value={historyFilter}
              onChange={(event) =>
                setHistoryFilter(event.target.value as "all" | SocialPlatform)
              }
            >
              <option value="all">All platforms</option>
              {PLATFORMS.map((platform) => (
                <option key={platform.key} value={platform.key}>
                  {platform.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="social-management__table-wrap">
          <table className="social-management__table">
            <thead>
              <tr>
                <th scope="col">Platform</th>
                <th scope="col">Followers</th>
                <th scope="col">Views</th>
                <th scope="col">Likes</th>
                <th scope="col">Comments</th>
                <th scope="col">Posts</th>
                <th scope="col">Source</th>
                <th scope="col">Captured</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.map((item) => (
                <tr key={item.id}>
                  <td data-label="Platform">
                    <strong>
                      {PLATFORMS.find((p) => p.key === item.platform)?.label ??
                        item.platform}
                    </strong>
                  </td>
                  <td data-label="Followers">{formatNumber(item.followers)}</td>
                  <td data-label="Views">{formatNumber(item.views)}</td>
                  <td data-label="Likes">{formatNumber(item.likes)}</td>
                  <td data-label="Comments">{formatNumber(item.comments)}</td>
                  <td data-label="Posts">{formatNumber(item.posts)}</td>
                  <td data-label="Source">{item.source}</td>
                  <td data-label="Captured">
                    {formatDateTime(item.captured_at)}
                  </td>
                </tr>
              ))}
              {!isLoading && !listError && filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={8} className="social-management__empty">
                    No social media snapshots recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
