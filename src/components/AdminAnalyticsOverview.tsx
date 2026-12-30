import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Database,
  Disc3,
  Download,
  ExternalLink,
  Globe,
  Lightbulb,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Play,
  RefreshCw,
  Server,
  Share2,
  Users,
} from "lucide-react";
import {
  getAdminBookings,
  getAdminMessages,
  getAdminWebsiteBookings,
  StaleDjangoSessionError,
  type AdminBooking,
  type AdminDashboardStats,
  type AdminMessage,
} from "../lib/djangoAuth";
import "./AdminAnalyticsOverview.css";

export type OverviewQuickSectionId =
  | "mixes"
  | "mix-comments"
  | "events"
  | "bookings"
  | "messages"
  | "suggestions"
  | "announcements";

interface AdminAnalyticsOverviewProps {
  dashboardStats: AdminDashboardStats | null;
  isLoadingStats: boolean;
  statsError: string | null;
  websiteBookingCount: number | null;
  onRefreshStats: () => void;
  onWebsiteCountChange: (count: number | null) => void;
  onSelectSection: (sectionId: OverviewQuickSectionId) => void;
}

interface ActivityEntry {
  id: string;
  type: string;
  title: string;
  description: string | null;
  createdAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function formatNumber(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "â€”";
  }
  return value.toLocaleString();
}

function formatDateTime(value: string): string {
  if (!value) {
    return "Date unavailable";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function percentage(part: number, total: number): number {
  if (total <= 0 || part <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((part / total) * 100));
}

function healthTone(status: string | null): "ok" | "warn" | "unknown" {
  if (!status) {
    return "unknown";
  }
  const normalized = status.trim().toLowerCase();
  if (
    normalized === "ok" ||
    normalized === "healthy" ||
    normalized === "operational" ||
    normalized === "connected" ||
    normalized === "up"
  ) {
    return "ok";
  }
  if (
    normalized === "degraded" ||
    normalized === "down" ||
    normalized === "error" ||
    normalized === "unhealthy" ||
    normalized === "offline"
  ) {
    return "warn";
  }
  return "unknown";
}

export default function AdminAnalyticsOverview({
  dashboardStats,
  isLoadingStats,
  statsError,
  websiteBookingCount,
  onRefreshStats,
  onWebsiteCountChange,
  onSelectSection,
}: AdminAnalyticsOverviewProps) {
  const [appBookings, setAppBookings] = useState<AdminBooking[] | null>(null);
  const [websiteBookings, setWebsiteBookings] = useState<unknown[] | null>(null);
  const [messages, setMessages] = useState<AdminMessage[] | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(true);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const fetchSupplementalData = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoadingDetails(true);
    setBookingsError(null);
    setMessagesError(null);

    const [appResult, websiteResult, messagesResult] = await Promise.allSettled([
      getAdminBookings(),
      getAdminWebsiteBookings(),
      getAdminMessages(),
    ]);

    if (requestId !== requestIdRef.current) {
      return;
    }

    const bookingFailures: string[] = [];

    if (appResult.status === "fulfilled") {
      setAppBookings(appResult.value);
    } else if (!(appResult.reason instanceof StaleDjangoSessionError)) {
      bookingFailures.push(
        appResult.reason instanceof Error
          ? appResult.reason.message
          : "Could not load app bookings.",
      );
    }

    if (websiteResult.status === "fulfilled") {
      setWebsiteBookings(websiteResult.value);
      onWebsiteCountChange(websiteResult.value.length);
    } else if (!(websiteResult.reason instanceof StaleDjangoSessionError)) {
      bookingFailures.push(
        websiteResult.reason instanceof Error
          ? websiteResult.reason.message
          : "Could not load website bookings.",
      );
    }

    if (bookingFailures.length > 0) {
      setBookingsError(bookingFailures.join(" "));
    }

    if (messagesResult.status === "fulfilled") {
      setMessages(messagesResult.value);
    } else if (!(messagesResult.reason instanceof StaleDjangoSessionError)) {
      setMessagesError(
        messagesResult.reason instanceof Error
          ? messagesResult.reason.message
          : "Could not load customer messages.",
      );
    }

    setIsLoadingDetails(false);
  }, [onWebsiteCountChange]);

  useEffect(() => {
    void Promise.resolve().then(fetchSupplementalData);
  }, [fetchSupplementalData]);

  function handleRefreshAll() {
    onRefreshStats();
    void fetchSupplementalData();
  }

  const bookingSummary = useMemo(() => {
    const statsBookings = dashboardStats?.bookings;
    const appList = appBookings ?? [];
    const websiteTotal =
      statsBookings?.website ??
      (websiteBookings !== null ? websiteBookings.length : websiteBookingCount);
    const appTotal =
      statsBookings?.app ??
      (appBookings !== null ? appList.length : null);

    const pending =
      statsBookings?.pending ??
      (appBookings !== null
        ? appList.filter((item) => item.status === "pending").length
        : null);
    const confirmed =
      statsBookings?.confirmed ??
      (appBookings !== null
        ? appList.filter((item) => item.status === "confirmed").length
        : null);
    const completed =
      statsBookings?.completed ??
      (appBookings !== null
        ? appList.filter((item) => item.status === "completed").length
        : null);

    const total =
      statsBookings?.total ??
      (websiteTotal !== null && appTotal !== null
        ? websiteTotal + appTotal
        : websiteTotal ?? appTotal);

    return {
      total,
      websiteTotal,
      appTotal,
      pending,
      confirmed,
      completed,
    };
  }, [appBookings, dashboardStats?.bookings, websiteBookingCount, websiteBookings]);

  const topMixes = useMemo(
    () => (dashboardStats?.top_mixes ?? []).slice(0, 5),
    [dashboardStats?.top_mixes],
  );
  const topMixMaxPlays = useMemo(
    () => Math.max(1, ...topMixes.map((mix) => mix.plays)),
    [topMixes],
  );

  const latestMessages = useMemo(() => {
    const source = dashboardStats?.latest_messages ?? messages ?? [];
    return [...source]
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
      .slice(0, 5);
  }, [dashboardStats?.latest_messages, messages]);

  const serverRecentActivity = dashboardStats?.recent_activity;
  const recentActivity = useMemo<ActivityEntry[]>(() => {
    if (serverRecentActivity) {
      return serverRecentActivity.slice(0, 6).map((item) => ({
        id: item.id,
        type: item.type,
        title: item.title,
        description: item.description,
        createdAt: item.created_at,
      }));
    }

    const items: ActivityEntry[] = [];
    for (const booking of appBookings ?? []) {
      items.push({
        id: `app-booking-${booking.id}`,
        type: "App Booking",
        title: `${booking.name} Â· ${booking.event_type}`,
        description: `Status: ${booking.status} Â· ${booking.location}`,
        createdAt: booking.created_at,
      });
    }

    for (const raw of websiteBookings ?? []) {
      if (!isRecord(raw)) {
        continue;
      }
      const id =
        typeof raw.id === "number" || typeof raw.id === "string"
          ? String(raw.id)
          : String(items.length);
      const name =
        typeof raw.name === "string" && raw.name.trim()
          ? raw.name.trim()
          : "Website visitor";
      const eventType =
        typeof raw.event_type === "string" && raw.event_type.trim()
          ? raw.event_type.trim()
          : "Booking inquiry";
      const createdAt =
        typeof raw.created_at === "string" ? raw.created_at : "";
      items.push({
        id: `web-booking-${id}`,
        type: "Website Booking",
        title: `${name} Â· ${eventType}`,
        description:
          typeof raw.email === "string" && raw.email.trim()
            ? raw.email.trim()
            : null,
        createdAt,
      });
    }

    for (const message of messages ?? []) {
      items.push({
        id: `message-${message.id}`,
        type: "Message",
        title: `${message.sender_name}: ${message.subject}`,
        description: `Status: ${message.status}`,
        createdAt: message.created_at,
      });
    }

    return items
      .sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      })
      .slice(0, 6);
  }, [appBookings, serverRecentActivity, messages, websiteBookings]);

  const subscriberBars = useMemo(() => {
    if (!dashboardStats) {
      return [];
    }
    const maxVal = Math.max(
      1,
      dashboardStats.subscribers.total,
      dashboardStats.subscribers.last_30_days,
      dashboardStats.subscribers.last_7_days,
      dashboardStats.subscribers.today,
    );
    return [
      {
        label: "Today",
        value: dashboardStats.subscribers.today,
        pct: percentage(dashboardStats.subscribers.today, maxVal),
      },
      {
        label: "7 Days",
        value: dashboardStats.subscribers.last_7_days,
        pct: percentage(dashboardStats.subscribers.last_7_days, maxVal),
      },
      {
        label: "30 Days",
        value: dashboardStats.subscribers.last_30_days,
        pct: percentage(dashboardStats.subscribers.last_30_days, maxVal),
      },
      {
        label: "Total",
        value: dashboardStats.subscribers.total,
        pct: percentage(dashboardStats.subscribers.total, maxVal),
      },
    ];
  }, [dashboardStats]);

  const trafficBars = useMemo(() => {
    if (!dashboardStats) {
      return [];
    }
    const maxVal = Math.max(
      1,
      dashboardStats.traffic.page_views,
      dashboardStats.traffic.unique_visitors,
      dashboardStats.traffic.page_views_last_7_days,
      dashboardStats.traffic.unique_visitors_last_7_days,
    );
    return [
      {
        label: "Visitors (7d)",
        value: dashboardStats.traffic.unique_visitors_last_7_days,
        pct: percentage(
          dashboardStats.traffic.unique_visitors_last_7_days,
          maxVal,
        ),
      },
      {
        label: "Visitors (All)",
        value: dashboardStats.traffic.unique_visitors,
        pct: percentage(dashboardStats.traffic.unique_visitors, maxVal),
      },
      {
        label: "Views (7d)",
        value: dashboardStats.traffic.page_views_last_7_days,
        pct: percentage(dashboardStats.traffic.page_views_last_7_days, maxVal),
      },
      {
        label: "Views (All)",
        value: dashboardStats.traffic.page_views,
        pct: percentage(dashboardStats.traffic.page_views, maxVal),
      },
    ];
  }, [dashboardStats]);

  const apiStatusText =
    dashboardStats?.system_health?.api ??
    (statsError
      ? "Degraded"
      : dashboardStats
        ? "Operational"
        : isLoadingStats
          ? "Checkingâ€¦"
          : "Unknown");
  const dbStatusText =
    dashboardStats?.system_health?.database ?? "Not reported by API";
  const cloudinaryStatusText =
    dashboardStats?.system_health?.cloudinary ?? "Not reported by API";

  const isAnyRefreshing = isLoadingStats || isLoadingDetails;

  return (
    <section className="admin-overview" aria-labelledby="overview-heading">
      <div className="admin-overview__header">
        <div>
          <h2 id="overview-heading" className="admin-overview__title">
            Analytics Overview
          </h2>
          <p className="admin-overview__subtitle">
            Live metrics across mixes, bookings, subscribers, traffic, messages,
            and platform health.
          </p>
        </div>

        <button
          type="button"
          className="admin-button"
          onClick={handleRefreshAll}
          disabled={isAnyRefreshing}
        >
          <RefreshCw size={15} aria-hidden />
          <span>{isAnyRefreshing ? "Refreshingâ€¦" : "Refresh dashboard"}</span>
        </button>
      </div>

      {isLoadingStats && !dashboardStats && (
        <p className="admin-status" role="status">
          Loading dashboard statisticsâ€¦
        </p>
      )}

      {statsError && (
        <div className="admin-alert" role="alert">
          <p>Could not load dashboard statistics: {statsError}</p>
          <button
            type="button"
            className="admin-button"
            onClick={handleRefreshAll}
            disabled={isAnyRefreshing}
          >
            Retry
          </button>
        </div>
      )}

      {isLoadingStats && !dashboardStats ? (
        <div className="admin-stats-grid" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="admin-card admin-card--skeleton" />
          ))}
        </div>
      ) : (
        <>
          <div className="admin-stats-grid">
            <article className="admin-card">
              <div className="admin-card__top">
                <h2>Total Mixes</h2>
                <Disc3 size={18} className="admin-card__icon" aria-hidden />
              </div>
              <h3>{formatNumber(dashboardStats?.mixes.total)}</h3>
              <p>
                Published: {formatNumber(dashboardStats?.mixes.published)} Â·
                Drafts: {formatNumber(dashboardStats?.mixes.drafts)}
              </p>
              {dashboardStats && (
                <div className="analytics-progress" aria-hidden="true">
                  <span
                    className="analytics-progress__fill analytics-progress__fill--cyan"
                    style={{
                      width: `${percentage(
                        dashboardStats.mixes.published,
                        dashboardStats.mixes.total,
                      )}%`,
                    }}
                  />
                </div>
              )}
            </article>

            <article className="admin-card">
              <div className="admin-card__top">
                <h2>Bookings (Website & App)</h2>
                <CalendarCheck
                  size={18}
                  className="admin-card__icon"
                  aria-hidden
                />
              </div>
              <h3>{formatNumber(bookingSummary.total)}</h3>
              <p>
                Website: {formatNumber(bookingSummary.websiteTotal)} Â· App:{" "}
                {formatNumber(bookingSummary.appTotal)}
              </p>
              <div className="analytics-badges">
                <span className="analytics-badge analytics-badge--pending">
                  Pending: {formatNumber(bookingSummary.pending)}
                </span>
                <span className="analytics-badge analytics-badge--confirmed">
                  Confirmed: {formatNumber(bookingSummary.confirmed)}
                </span>
                <span className="analytics-badge analytics-badge--completed">
                  Completed: {formatNumber(bookingSummary.completed)}
                </span>
              </div>
            </article>

            <article className="admin-card">
              <div className="admin-card__top">
                <h2>Subscribers</h2>
                <Users size={18} className="admin-card__icon" aria-hidden />
              </div>
              <h3>{formatNumber(dashboardStats?.subscribers.total)}</h3>
              <p>
                Today: +{formatNumber(dashboardStats?.subscribers.today)} Â· 7d: +
                {formatNumber(dashboardStats?.subscribers.last_7_days)} Â· 30d: +
                {formatNumber(dashboardStats?.subscribers.last_30_days)}
              </p>
            </article>

            <article className="admin-card">
              <div className="admin-card__top">
                <h2>Unique Visitors</h2>
                <Globe size={18} className="admin-card__icon" aria-hidden />
              </div>
              <h3>{formatNumber(dashboardStats?.traffic.unique_visitors)}</h3>
              <p>
                Page views: {formatNumber(dashboardStats?.traffic.page_views)} Â·
                Last 7d:{" "}
                {formatNumber(dashboardStats?.traffic.unique_visitors_last_7_days)}
              </p>
            </article>

            <article className="admin-card">
              <div className="admin-card__top">
                <h2>Mix Plays & Downloads</h2>
                <Play size={18} className="admin-card__icon" aria-hidden />
              </div>
              <h3>{formatNumber(dashboardStats?.traffic.mix_plays)} plays</h3>
              <p>
                <Download
                  size={13}
                  className="analytics-inline-icon"
                  aria-hidden
                />{" "}
                Downloads: {formatNumber(dashboardStats?.traffic.mix_downloads)}
              </p>
              {dashboardStats && (
                <div className="analytics-progress" aria-hidden="true">
                  <span
                    className="analytics-progress__fill analytics-progress__fill--emerald"
                    style={{
                      width: `${percentage(
                        dashboardStats.traffic.mix_downloads,
                        Math.max(
                          1,
                          dashboardStats.traffic.mix_plays +
                            dashboardStats.traffic.mix_downloads,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              )}
            </article>

            <article className="admin-card">
              <div className="admin-card__top">
                <h2>Events & Suggestions</h2>
                <CalendarDays
                  size={18}
                  className="admin-card__icon"
                  aria-hidden
                />
              </div>
              <h3>
                {formatNumber(dashboardStats?.events.total)} events Â·{" "}
                {formatNumber(dashboardStats?.suggestions.total)} suggestions
              </h3>
              <p>
                Events: {formatNumber(dashboardStats?.events.published)} pub /{" "}
                {formatNumber(dashboardStats?.events.drafts)} draft Â·
                Suggestions: {formatNumber(dashboardStats?.suggestions.new)} new
                / {formatNumber(dashboardStats?.suggestions.reviewed)} reviewed
              </p>
            </article>
          </div>

          {bookingsError && (
            <div className="admin-alert" role="alert">
              <p>Partial bookings data unavailable: {bookingsError}</p>
            </div>
          )}

          <div className="analytics-grid analytics-grid--two">
            <section className="analytics-panel" aria-label="Subscriber growth">
              <div className="analytics-panel__header">
                <div>
                  <h3>Subscriber Growth</h3>
                  <p>New subscribers across today, 7 days, 30 days, and total.</p>
                </div>
                <BarChart3 size={18} className="admin-card__icon" aria-hidden />
              </div>
              {subscriberBars.length === 0 ? (
                <p className="analytics-empty">
                  Subscriber statistics are unavailable.
                </p>
              ) : (
                <div className="analytics-vchart">
                  {subscriberBars.map((bar) => (
                    <div key={bar.label} className="analytics-vchart__col">
                      <span className="analytics-vchart__val">
                        {formatNumber(bar.value)}
                      </span>
                      <div className="analytics-vchart__track">
                        <div
                          className="analytics-vchart__bar analytics-vchart__bar--cyan"
                          style={{ height: `${Math.max(bar.pct, 4)}%` }}
                        />
                      </div>
                      <span className="analytics-vchart__label">
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="analytics-panel" aria-label="Traffic trends">
              <div className="analytics-panel__header">
                <div>
                  <h3>Traffic Trends</h3>
                  <p>Unique visitors and page views (last 7 days vs all-time).</p>
                </div>
                <Activity size={18} className="admin-card__icon" aria-hidden />
              </div>
              {trafficBars.length === 0 ? (
                <p className="analytics-empty">
                  Traffic statistics are unavailable.
                </p>
              ) : (
                <div className="analytics-vchart">
                  {trafficBars.map((bar) => (
                    <div key={bar.label} className="analytics-vchart__col">
                      <span className="analytics-vchart__val">
                        {formatNumber(bar.value)}
                      </span>
                      <div className="analytics-vchart__track">
                        <div
                          className="analytics-vchart__bar analytics-vchart__bar--violet"
                          style={{ height: `${Math.max(bar.pct, 4)}%` }}
                        />
                      </div>
                      <span className="analytics-vchart__label">
                        {bar.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="analytics-grid analytics-grid--two">
            <section
              className="analytics-panel"
              aria-label="Top 5 most played mixes"
            >
              <div className="analytics-panel__header">
                <div>
                  <h3>Top 5 Most Played Mixes</h3>
                  <p>Ranked by total plays recorded by the backend.</p>
                </div>
                <Disc3 size={18} className="admin-card__icon" aria-hidden />
              </div>
              {topMixes.length === 0 ? (
                <p className="analytics-empty">No mix play data recorded yet.</p>
              ) : (
                <ol className="analytics-hchart">
                  {topMixes.map((mix, index) => (
                    <li key={mix.mix_id} className="analytics-hchart__row">
                      <div className="analytics-hchart__meta">
                        <span className="analytics-hchart__rank">
                          #{index + 1}
                        </span>
                        <span className="analytics-hchart__name">
                          {mix["mix__title"]}
                        </span>
                        <span className="analytics-hchart__value">
                          {formatNumber(mix.plays)} plays
                        </span>
                      </div>
                      <div
                        className="analytics-hchart__track"
                        aria-hidden="true"
                      >
                        <div
                          className="analytics-hchart__fill"
                          style={{
                            width: `${percentage(mix.plays, topMixMaxPlays)}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section
              className="analytics-panel"
              aria-label="Social media statistics and growth"
            >
              <div className="analytics-panel__header">
                <div>
                  <h3>Social Media Statistics</h3>
                  <p>Audience reach and growth reported by the backend.</p>
                </div>
                <Share2 size={18} className="admin-card__icon" aria-hidden />
              </div>
              {dashboardStats?.social_media &&
              dashboardStats.social_media.length > 0 ? (
                <div className="analytics-social-list">
                  {dashboardStats.social_media.map((item) => (
                    <div key={item.platform} className="analytics-social-item">
                      <div>
                        <strong>{item.platform}</strong>
                        {item.growth_label ? (
                          <span>{item.growth_label}</span>
                        ) : item.growth !== null ? (
                          <span>
                            {item.growth >= 0 ? "+" : ""}
                            {item.growth.toLocaleString()} growth
                          </span>
                        ) : (
                          <span>Growth not reported</span>
                        )}
                      </div>
                      <span className="analytics-social-item__count">
                        {formatNumber(item.followers)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="analytics-empty">
                  Social media statistics are not provided by{" "}
                  <code>/api/admin/dashboard/stats/</code> yet.
                </p>
              )}
            </section>
          </div>

          <div className="analytics-grid analytics-grid--two">
            <section className="analytics-panel" aria-label="Recent activity">
              <div className="analytics-panel__header">
                <div>
                  <h3>Recent Activity</h3>
                  <p>Latest bookings and customer inbox events.</p>
                </div>
                <Activity size={18} className="admin-card__icon" aria-hidden />
              </div>
              {isLoadingDetails && recentActivity.length === 0 ? (
                <p className="analytics-empty">Loading recent activityâ€¦</p>
              ) : recentActivity.length === 0 ? (
                <p className="analytics-empty">No recent activity yet.</p>
              ) : (
                <ul className="analytics-feed">
                  {recentActivity.map((item) => (
                    <li key={item.id} className="analytics-feed__item">
                      <div className="analytics-feed__top">
                        <span className="analytics-feed__type">
                          {item.type}
                        </span>
                        <time className="analytics-feed__time">
                          {formatDateTime(item.createdAt)}
                        </time>
                      </div>
                      <p className="analytics-feed__title">{item.title}</p>
                      {item.description && (
                        <p className="analytics-feed__desc">
                          {item.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              className="analytics-panel"
              aria-label="Latest customer messages"
            >
              <div className="analytics-panel__header">
                <div>
                  <h3>Latest Customer Messages</h3>
                  <p>Most recent inquiries from the customer inbox.</p>
                </div>
                <button
                  type="button"
                  className="admin-button analytics-panel__cta"
                  onClick={() => onSelectSection("messages")}
                >
                  <MessageSquare size={14} aria-hidden />
                  <span>Open Inbox</span>
                </button>
              </div>
              {isLoadingDetails && latestMessages.length === 0 ? (
                <p className="analytics-empty">Loading latest messagesâ€¦</p>
              ) : messagesError && latestMessages.length === 0 ? (
                <p className="analytics-error-inline" role="alert">
                  Could not load customer messages: {messagesError}
                </p>
              ) : latestMessages.length === 0 ? (
                <p className="analytics-empty">No customer messages yet.</p>
              ) : (
                <ul className="analytics-feed">
                  {latestMessages.map((msg) => (
                    <li key={msg.id} className="analytics-feed__item">
                      <div className="analytics-feed__top">
                        <span className="analytics-feed__type">
                          {msg.sender_name} Â· {msg.status}
                        </span>
                        <time className="analytics-feed__time">
                          {formatDateTime(msg.created_at)}
                        </time>
                      </div>
                      <p className="analytics-feed__title">{msg.subject}</p>
                      <p className="analytics-feed__desc">{msg.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="analytics-panel" aria-label="System health">
            <div className="analytics-panel__header">
              <div>
                <h3>System Health</h3>
                <p>Database, Cloudinary, and API availability status.</p>
              </div>
              <Server size={18} className="admin-card__icon" aria-hidden />
            </div>
            <div className="analytics-health-grid">
              <div className="analytics-health-card">
                <div className="analytics-health-card__label">
                  <Database size={16} aria-hidden />
                  <span>Database</span>
                </div>
                <span
                  className={`analytics-health-pill analytics-health-pill--${healthTone(
                    dashboardStats?.system_health?.database ?? null,
                  )}`}
                >
                  {dbStatusText}
                </span>
              </div>

              <div className="analytics-health-card">
                <div className="analytics-health-card__label">
                  <Globe size={16} aria-hidden />
                  <span>Cloudinary</span>
                </div>
                <span
                  className={`analytics-health-pill analytics-health-pill--${healthTone(
                    dashboardStats?.system_health?.cloudinary ?? null,
                  )}`}
                >
                  {cloudinaryStatusText}
                </span>
              </div>

              <div className="analytics-health-card">
                <div className="analytics-health-card__label">
                  <Server size={16} aria-hidden />
                  <span>API Status</span>
                </div>
                <span
                  className={`analytics-health-pill analytics-health-pill--${healthTone(
                    apiStatusText,
                  )}`}
                >
                  {apiStatusText}
                </span>
              </div>
            </div>
          </section>
        </>
      )}

      <div className="admin-quick-links">
        <h2>Quick Links</h2>
        <div className="admin-quick-links__list">
          <button
            type="button"
            className="admin-quick-link"
            onClick={() => onSelectSection("mixes")}
          >
            <Disc3 size={16} aria-hidden />
            <span>Manage Mixes</span>
          </button>

          <button
            type="button"
            className="admin-quick-link"
            onClick={() => onSelectSection("mix-comments")}
          >
            <MessageCircle size={16} aria-hidden />
            <span>Mix Comments</span>
          </button>

          <button
            type="button"
            className="admin-quick-link"
            onClick={() => onSelectSection("events")}
          >
            <CalendarDays size={16} aria-hidden />
            <span>Manage Events</span>
          </button>

          <button
            type="button"
            className="admin-quick-link"
            onClick={() => onSelectSection("bookings")}
          >
            <CalendarCheck size={16} aria-hidden />
            <span>Open Bookings</span>
          </button>

          <button
            type="button"
            className="admin-quick-link"
            onClick={() => onSelectSection("messages")}
          >
            <MessageSquare size={16} aria-hidden />
            <span>Customer Messages</span>
          </button>

          <button
            type="button"
            className="admin-quick-link"
            onClick={() => onSelectSection("suggestions")}
          >
            <Lightbulb size={16} aria-hidden />
            <span>Mix Suggestions</span>
          </button>

          <button
            type="button"
            className="admin-quick-link"
            onClick={() => onSelectSection("announcements")}
          >
            <Megaphone size={16} aria-hidden />
            <span>Send Announcement</span>
          </button>

          <a
            href="https://analytics.google.com"
            target="_blank"
            rel="noreferrer"
            className="admin-quick-link"
          >
            <ExternalLink size={16} aria-hidden />
            <span>Open Google Analytics</span>
          </a>

          <a href="/" className="admin-quick-link">
            <Globe size={16} aria-hidden />
            <span>View Website</span>
          </a>
        </div>
      </div>
    </section>
  );
}
