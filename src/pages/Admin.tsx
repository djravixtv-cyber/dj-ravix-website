import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import {
  CalendarCheck,
  CalendarDays,
  Disc3,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  RefreshCw,
  X,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import {
  getAdminDashboardStats,
  StaleDjangoSessionError,
  type AdminDashboardStats,
} from "../lib/djangoAuth";
import AdminAnnouncementManagement from "../components/AdminAnnouncementManagement";
import AdminEventManagement from "../components/AdminEventManagement";
import AdminMixManagement from "../components/AdminMixManagement";
import AdminBookingsManagement from "../components/AdminBookingsManagement";
import AdminMessageManagement from "../components/AdminMessageManagement";
import AdminSuggestionManagement from "../components/AdminSuggestionManagement";
import AdminErrorBoundary from "../components/AdminErrorBoundary";
import "./Admin.css";

type AdminSectionId =
  | "overview"
  | "mixes"
  | "events"
  | "bookings"
  | "messages"
  | "suggestions"
  | "announcements";

interface AdminSectionConfig {
  id: AdminSectionId;
  label: string;
  title: string;
  subtitle: string;
  icon: ComponentType<{ className?: string; size?: number; "aria-hidden"?: boolean }>;
}

const ADMIN_SECTIONS: readonly AdminSectionConfig[] = [
  {
    id: "overview",
    label: "Overview",
    title: "Dashboard Overview",
    subtitle: "Live metrics across mixes, bookings, visitors, and community activity.",
    icon: LayoutDashboard,
  },
  {
    id: "mixes",
    label: "Mix Management",
    title: "Mix Management",
    subtitle: "Upload, publish, edit, and organize DJ Ravix mixes.",
    icon: Disc3,
  },
  {
    id: "events",
    label: "Events",
    title: "Events Management",
    subtitle: "Create, edit, publish, and manage upcoming DJ Ravix events.",
    icon: CalendarDays,
  },
  {
    id: "bookings",
    label: "Bookings",
    title: "Bookings Inbox",
    subtitle: "Review website booking requests and manage Android app bookings.",
    icon: CalendarCheck,
  },
  {
    id: "messages",
    label: "Messages",
    title: "Customer Messages",
    subtitle: "Read customer inbox messages and update status or replies.",
    icon: MessageSquare,
  },
  {
    id: "suggestions",
    label: "Suggestions",
    title: "Mix Suggestions",
    subtitle: "Review customer mix suggestions and update their status.",
    icon: Lightbulb,
  },
  {
    id: "announcements",
    label: "Announcements",
    title: "Announcements",
    subtitle: "Broadcast important updates directly to active app users.",
    icon: Megaphone,
  },
];

export default function Admin() {
  const [activeSection, setActiveSection] = useState<AdminSectionId>("overview");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [websiteBookingCount, setWebsiteBookingCount] = useState<number | null>(
    null,
  );
  const [dashboardStats, setDashboardStats] =
    useState<AdminDashboardStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const statsRequestIdRef = useRef(0);
  const { user, logout } = useAuth();

  const handleWebsiteBookingCountChange = useCallback(
    (count: number | null) => setWebsiteBookingCount(count),
    [],
  );

  const fetchDashboardStats = useCallback(async () => {
    const requestId = ++statsRequestIdRef.current;
    setIsLoadingStats(true);
    setStatsError(null);
    try {
      const stats = await getAdminDashboardStats();
      if (requestId === statsRequestIdRef.current) {
        setDashboardStats(stats);
      }
    } catch (error) {
      if (
        requestId === statsRequestIdRef.current &&
        !(error instanceof StaleDjangoSessionError)
      ) {
        setStatsError(
          error instanceof Error
            ? error.message
            : "Could not load dashboard statistics.",
        );
      }
    } finally {
      if (requestId === statsRequestIdRef.current) {
        setIsLoadingStats(false);
      }
    }
  }, []);

  const handleStatsRefresh = useCallback(() => {
    void fetchDashboardStats();
  }, [fetchDashboardStats]);

  useEffect(() => {
    void Promise.resolve().then(fetchDashboardStats);
  }, [fetchDashboardStats]);

  useEffect(() => {
    if (!isMobileMenuOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMobileMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenuOpen]);

  function handleSelectSection(sectionId: AdminSectionId) {
    setActiveSection(sectionId);
    setIsMobileMenuOpen(false);
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    await logout();
  }

  const currentSection =
    ADMIN_SECTIONS.find((section) => section.id === activeSection) ??
    ADMIN_SECTIONS[0];

  return (
    <div className="admin-shell">
      <div
        className={`admin-sidebar__backdrop ${
          isMobileMenuOpen ? "admin-sidebar__backdrop--open" : ""
        }`}
        aria-hidden="true"
        onClick={() => setIsMobileMenuOpen(false)}
      />

      <aside
        id="admin-sidebar"
        className={`admin-sidebar ${isMobileMenuOpen ? "admin-sidebar--open" : ""}`}
        aria-label="Admin dashboard navigation"
      >
        <div className="admin-sidebar__top">
          <div className="admin-sidebar__brand-row">
            <div className="admin-brand">
              <img
                src="/ravix-logo.png"
                alt="DJ Ravix Hub"
                className="admin-brand__logo"
              />
              <div className="admin-brand__text">
                <p className="admin-brand__title">DJ RAVIX HUB</p>
                <p className="admin-brand__subtitle">Owner Dashboard</p>
              </div>
            </div>

            <button
              type="button"
              className="admin-sidebar__close"
              onClick={() => setIsMobileMenuOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={18} aria-hidden />
            </button>
          </div>

          <nav className="admin-nav" aria-label="Dashboard sections">
            <p className="admin-nav__label">Navigation</p>
            {ADMIN_SECTIONS.map((section) => {
              const Icon = section.icon;
              const isActive = activeSection === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  className={`admin-nav__item ${
                    isActive ? "admin-nav__item--active" : ""
                  }`}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => handleSelectSection(section.id)}
                >
                  <Icon className="admin-nav__icon" size={18} aria-hidden />
                  <span>{section.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="admin-sidebar__footer">
          {user?.email && (
            <div className="admin-owner-chip">
              <span className="admin-owner-chip__role">Signed in as Owner</span>
              <span className="admin-owner-chip__email">{user.email}</span>
            </div>
          )}

          <div className="admin-sidebar__links">
            <a href="/" className="admin-sidebar__link">
              <Globe size={15} aria-hidden />
              <span>View Website</span>
            </a>
            <a
              href="https://analytics.google.com"
              target="_blank"
              rel="noreferrer"
              className="admin-sidebar__link"
            >
              <ExternalLink size={15} aria-hidden />
              <span>Google Analytics</span>
            </a>
          </div>

          <button
            type="button"
            className="admin-button admin-button--full"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={16} aria-hidden />
            <span>{isLoggingOut ? "Signing out…" : "Log out"}</span>
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar__left">
            <button
              type="button"
              className="admin-topbar__menu"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="admin-sidebar"
            >
              <Menu size={20} aria-hidden />
            </button>

            <div className="admin-topbar__titles">
              <p className="admin-topbar__eyebrow">DJ Ravix Admin Dashboard</p>
              <h1 className="admin-topbar__heading">{currentSection.title}</h1>
            </div>
          </div>

          <div className="admin-topbar__actions">
            <button
              type="button"
              className="admin-button"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              <LogOut size={16} aria-hidden />
              <span className="admin-button__label">
                {isLoggingOut ? "Signing out…" : "Log out"}
              </span>
            </button>
          </div>
        </header>

        <main className="admin-content">
          <div
            className="admin-panel"
            hidden={activeSection !== "overview"}
            aria-hidden={activeSection !== "overview"}
          >
            <AdminErrorBoundary sectionName="Overview">
              <section className="admin-overview" aria-labelledby="overview-heading">
              <div className="admin-overview__header">
                <div>
                  <h2 id="overview-heading" className="admin-overview__title">
                    Overview
                  </h2>
                  <p className="admin-overview__subtitle">
                    {currentSection.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  className="admin-button"
                  onClick={() => void fetchDashboardStats()}
                  disabled={isLoadingStats}
                >
                  <RefreshCw size={15} aria-hidden />
                  <span>{isLoadingStats ? "Refreshing…" : "Refresh stats"}</span>
                </button>
              </div>

              {isLoadingStats && !dashboardStats && (
                <p className="admin-status" role="status">
                  Loading dashboard statistics…
                </p>
              )}

              {statsError && (
                <div className="admin-alert" role="alert">
                  <p>Could not load dashboard statistics: {statsError}</p>
                  <button
                    type="button"
                    className="admin-button"
                    onClick={() => void fetchDashboardStats()}
                    disabled={isLoadingStats}
                  >
                    Retry
                  </button>
                </div>
              )}

              {isLoadingStats && !dashboardStats ? (
                <div className="admin-stats-grid" aria-hidden="true">
                  {Array.from({ length: 8 }).map((_, index) => (
                    <div
                      key={index}
                      className="admin-card admin-card--skeleton"
                    />
                  ))}
                </div>
              ) : (
                <div className="admin-stats-grid">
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
                    <p>Requests collected from the website booking form</p>
                  </div>

                  <div className="admin-card">
                    <h2>Unique Visitors</h2>
                    <h3>{dashboardStats?.traffic.unique_visitors ?? "—"}</h3>
                    <p>
                      Page views: {dashboardStats?.traffic.page_views ?? "—"} ·
                      Last 7 days:{" "}
                      {dashboardStats?.traffic.unique_visitors_last_7_days ?? "—"}
                    </p>
                  </div>

                  <div className="admin-card">
                    <h2>Events</h2>
                    <h3>{dashboardStats?.events.total ?? "—"}</h3>
                    <p>
                      Published: {dashboardStats?.events.published ?? "—"} ·
                      Drafts: {dashboardStats?.events.drafts ?? "—"}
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
                      Today: {dashboardStats?.subscribers.today ?? "—"} · Last 7
                      days: {dashboardStats?.subscribers.last_7_days ?? "—"}
                    </p>
                  </div>

                  <div className="admin-card">
                    <h2>Mix Engagement</h2>
                    <h3>{dashboardStats?.traffic.mix_plays ?? "—"} plays</h3>
                    <p>
                      Downloads: {dashboardStats?.traffic.mix_downloads ?? "—"}
                    </p>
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
              )}

              <div className="admin-quick-links">
                <h2>Quick Links</h2>
                <div className="admin-quick-links__list">
                  <button
                    type="button"
                    className="admin-quick-link"
                    onClick={() => handleSelectSection("mixes")}
                  >
                    <Disc3 size={16} aria-hidden />
                    <span>Manage Mixes</span>
                  </button>

                  <button
                    type="button"
                    className="admin-quick-link"
                    onClick={() => handleSelectSection("events")}
                  >
                    <CalendarDays size={16} aria-hidden />
                    <span>Manage Events</span>
                  </button>

                  <button
                    type="button"
                    className="admin-quick-link"
                    onClick={() => handleSelectSection("bookings")}
                  >
                    <CalendarCheck size={16} aria-hidden />
                    <span>Open Bookings</span>
                  </button>

                  <button
                    type="button"
                    className="admin-quick-link"
                    onClick={() => handleSelectSection("messages")}
                  >
                    <MessageSquare size={16} aria-hidden />
                    <span>Customer Messages</span>
                  </button>

                  <button
                    type="button"
                    className="admin-quick-link"
                    onClick={() => handleSelectSection("suggestions")}
                  >
                    <Lightbulb size={16} aria-hidden />
                    <span>Mix Suggestions</span>
                  </button>

                  <button
                    type="button"
                    className="admin-quick-link"
                    onClick={() => handleSelectSection("announcements")}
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
            </AdminErrorBoundary>
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "mixes"}
            aria-hidden={activeSection !== "mixes"}
          >
            <AdminErrorBoundary sectionName="Mix Management">
              <AdminMixManagement onMixesChanged={handleStatsRefresh} />
            </AdminErrorBoundary>
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "events"}
            aria-hidden={activeSection !== "events"}
          >
            <AdminErrorBoundary sectionName="Events Management">
              <AdminEventManagement onEventsChanged={handleStatsRefresh} />
            </AdminErrorBoundary>
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "bookings"}
            aria-hidden={activeSection !== "bookings"}
          >
            <AdminErrorBoundary sectionName="Bookings">
              <AdminBookingsManagement
                onWebsiteCountChange={handleWebsiteBookingCountChange}
              />
            </AdminErrorBoundary>
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "messages"}
            aria-hidden={activeSection !== "messages"}
          >
            <AdminErrorBoundary sectionName="Customer Messages">
              <AdminMessageManagement />
            </AdminErrorBoundary>
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "suggestions"}
            aria-hidden={activeSection !== "suggestions"}
          >
            <AdminErrorBoundary sectionName="Mix Suggestions">
              <AdminSuggestionManagement />
            </AdminErrorBoundary>
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "announcements"}
            aria-hidden={activeSection !== "announcements"}
          >
            <AdminErrorBoundary sectionName="Announcements">
              <AdminAnnouncementManagement />
            </AdminErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
