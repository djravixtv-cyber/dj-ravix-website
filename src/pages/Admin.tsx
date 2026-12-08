import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import {
  getAdminDashboardStats,
  type AdminDashboardStats,
} from "../lib/djangoAuth";
import AdminAnnouncementManagement from "../components/AdminAnnouncementManagement";
import AdminMixManagement from "../components/AdminMixManagement";
import AdminBookingsManagement from "../components/AdminBookingsManagement";

export default function Admin() {
  const [websiteBookingCount, setWebsiteBookingCount] = useState<number | null>(
    null,
  );
  const [dashboardStats, setDashboardStats] =
    useState<AdminDashboardStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { logout } = useAuth();

  const handleWebsiteBookingCountChange = useCallback(
    (count: number | null) => setWebsiteBookingCount(count),
    [],
  );

  const fetchDashboardStats = useCallback(async () => {
    setIsLoadingStats(true);
    setStatsError(null);
    try {
      setDashboardStats(await getAdminDashboardStats());
    } catch (error) {
      setStatsError(
        error instanceof Error
          ? error.message
          : "Could not load dashboard statistics.",
      );
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(fetchDashboardStats);
  }, [fetchDashboardStats]);

  async function handleLogout() {
    setIsLoggingOut(true);
    await logout();
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#020617",
        color: "white",
        padding: "40px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          style={{
            padding: "10px 16px",
            background: "#0f172a",
            color: "#00ffff",
            border: "1px solid #00ffff",
            borderRadius: "8px",
            cursor: isLoggingOut ? "wait" : "pointer",
          }}
        >
          {isLoggingOut ? "Signing out…" : "Log out"}
        </button>
      </div>

      <h1
        style={{
          color: "#00ffff",
          marginBottom: "30px",
          textAlign: "center",
        }}
      >
        DJ Ravix Admin Dashboard
      </h1>

      {isLoadingStats && (
        <p role="status" style={{ textAlign: "center", marginBottom: "20px" }}>
          Loading dashboard statistics…
        </p>
      )}
      {statsError && (
        <div
          role="alert"
          style={{ textAlign: "center", marginBottom: "20px", color: "#fca5a5" }}
        >
          <p>Could not load dashboard statistics: {statsError}</p>
          <button
            type="button"
            onClick={() => void fetchDashboardStats()}
            disabled={isLoadingStats}
            style={{
              marginTop: "10px",
              padding: "8px 14px",
              background: "#0f172a",
              color: "#00ffff",
              border: "1px solid #00ffff",
              borderRadius: "8px",
              cursor: isLoadingStats ? "wait" : "pointer",
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))",
          gap: "20px",
        }}
      >
        <div className="admin-card">
          <h2>Total Mixes</h2>
          <h3>{dashboardStats?.mixes.total ?? "—"}</h3>
          <p>
            Published: {dashboardStats?.mixes.published ?? "—"} · Drafts:{" "}
            {dashboardStats?.mixes.drafts ?? "—"}
          </p>
        </div>

        <div className="admin-card">
          <h2>Website Bookings</h2>
          <h3>{websiteBookingCount ?? "—"}</h3>
        </div>

        <div className="admin-card">
          <h2>Unique Visitors</h2>
          <h3>{dashboardStats?.traffic.unique_visitors ?? "—"}</h3>
          <p>
            Page views: {dashboardStats?.traffic.page_views ?? "—"} · Last 7
            days: {dashboardStats?.traffic.unique_visitors_last_7_days ?? "—"}
          </p>
        </div>

        <div className="admin-card">
          <h2>Events</h2>
          <h3>{dashboardStats?.events.total ?? "—"}</h3>
          <p>
            Published: {dashboardStats?.events.published ?? "—"} · Drafts:{" "}
            {dashboardStats?.events.drafts ?? "—"}
          </p>
        </div>

        <div className="admin-card">
          <h2>Suggestions</h2>
          <h3>{dashboardStats?.suggestions.total ?? "—"}</h3>
          <p>
            New: {dashboardStats?.suggestions.new ?? "—"} · Reviewed:{" "}
            {dashboardStats?.suggestions.reviewed ?? "—"}
          </p>
        </div>

        <div className="admin-card">
          <h2>Subscribers</h2>
          <h3>{dashboardStats?.subscribers.total ?? "—"}</h3>
          <p>
            Today: {dashboardStats?.subscribers.today ?? "—"} · Last 7 days:{" "}
            {dashboardStats?.subscribers.last_7_days ?? "—"}
          </p>
        </div>

        <div className="admin-card">
          <h2>Mix Engagement</h2>
          <h3>{dashboardStats?.traffic.mix_plays ?? "—"} plays</h3>
          <p>Downloads: {dashboardStats?.traffic.mix_downloads ?? "—"}</p>
        </div>

        <div className="admin-card">
          <h2>Most Played Mix</h2>
          {dashboardStats?.top_mixes[0] ? (
            <>
              <h3>{dashboardStats.top_mixes[0]["mix__title"]}</h3>
              <p>{dashboardStats.top_mixes[0].plays} plays</p>
            </>
          ) : (
            <h3>{dashboardStats ? "No play data" : "—"}</h3>
          )}
        </div>
      </div>

      <div style={{ marginTop: "40px" }}>
        <h2 style={{ color: "#00ffff" }}>Quick Links</h2>

        <p>
          <a
            href="https://analytics.google.com"
            target="_blank"
            rel="noreferrer"
            style={{ color: "#00ffff" }}
          >
            Open Google Analytics
          </a>
        </p>

        <p>
          <a href="/" style={{ color: "#00ffff" }}>
            View Website
          </a>
        </p>
      </div>

      <AdminAnnouncementManagement />
      <AdminMixManagement />

      <AdminBookingsManagement
        onWebsiteCountChange={handleWebsiteBookingCountChange}
      />
    </div>
  );
}