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
  MessageCircle,
  MessagesSquare,
  MessageSquare,
  Share2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import {
  getAdminDashboardStats,
  StaleDjangoSessionError,
  type AdminDashboardStats,
} from "../lib/djangoAuth";
import AdminAnalyticsOverview from "../components/AdminAnalyticsOverview";
import AdminAnnouncementManagement from "../components/AdminAnnouncementManagement";
import AdminEventManagement from "../components/AdminEventManagement";
import AdminMixCommentManagement from "../components/AdminMixCommentManagement";
import AdminMixManagement from "../components/AdminMixManagement";
import AdminBookingsManagement from "../components/AdminBookingsManagement";
import AdminMessageManagement from "../components/AdminMessageManagement";
import AdminPrivateChatManagement from "../components/AdminPrivateChatManagement";
import AdminSocialMediaManagement from "../components/AdminSocialMediaManagement";
import AdminSuggestionManagement from "../components/AdminSuggestionManagement";
import AdminUserManagement from "../components/AdminUserManagement";
import AdminErrorBoundary from "../components/AdminErrorBoundary";
import "./Admin.css";

type AdminSectionId =
  | "overview"
  | "mixes"
  | "mix-comments"
  | "events"
  | "bookings"
  | "messages"
  | "private-chat"
  | "suggestions"
  | "social-media"
  | "users"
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
    id: "mix-comments",
    label: "Mix Comments",
    title: "Mix Comments",
    subtitle: "Moderate listener comments on DJ Ravix mixes.",
    icon: MessageCircle,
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
    id: "private-chat",
    label: "Private Chat",
    title: "Private Admin Chat",
    subtitle: "View private listener conversations and send direct replies.",
    icon: MessagesSquare,
  },
  {
    id: "suggestions",
    label: "Suggestions",
    title: "Mix Suggestions",
    subtitle: "Review customer mix suggestions and update their status.",
    icon: Lightbulb,
  },
  {
    id: "social-media",
    label: "Social Media",
    title: "Social Media",
    subtitle: "Manage social platform connections, syncs, and manual snapshots.",
    icon: Share2,
  },
  {
    id: "users",
    label: "Users",
    title: "User Management",
    subtitle: "View registered accounts and manage active status.",
    icon: Users,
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
  const [visitedSections, setVisitedSections] = useState<Set<AdminSectionId>>(
    () => new Set(["overview"]),
  );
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
    setVisitedSections((current) => {
      if (current.has(sectionId)) {
        return current;
      }
      const next = new Set(current);
      next.add(sectionId);
      return next;
    });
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
              <AdminAnalyticsOverview
                dashboardStats={dashboardStats}
                isLoadingStats={isLoadingStats}
                statsError={statsError}
                websiteBookingCount={websiteBookingCount}
                onRefreshStats={handleStatsRefresh}
                onWebsiteCountChange={handleWebsiteBookingCountChange}
                onSelectSection={handleSelectSection}
              />
            </AdminErrorBoundary>
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "mixes"}
            aria-hidden={activeSection !== "mixes"}
          >
            {visitedSections.has("mixes") && (
              <AdminErrorBoundary sectionName="Mix Management">
                <AdminMixManagement onMixesChanged={handleStatsRefresh} />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "mix-comments"}
            aria-hidden={activeSection !== "mix-comments"}
          >
            {visitedSections.has("mix-comments") && (
              <AdminErrorBoundary sectionName="Mix Comments">
                <AdminMixCommentManagement />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "events"}
            aria-hidden={activeSection !== "events"}
          >
            {visitedSections.has("events") && (
              <AdminErrorBoundary sectionName="Events Management">
                <AdminEventManagement onEventsChanged={handleStatsRefresh} />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "bookings"}
            aria-hidden={activeSection !== "bookings"}
          >
            {visitedSections.has("bookings") && (
              <AdminErrorBoundary sectionName="Bookings">
                <AdminBookingsManagement
                  onWebsiteCountChange={handleWebsiteBookingCountChange}
                />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "messages"}
            aria-hidden={activeSection !== "messages"}
          >
            {visitedSections.has("messages") && (
              <AdminErrorBoundary sectionName="Customer Messages">
                <AdminMessageManagement />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "private-chat"}
            aria-hidden={activeSection !== "private-chat"}
          >
            {visitedSections.has("private-chat") && (
              <AdminErrorBoundary sectionName="Private Admin Chat">
                <AdminPrivateChatManagement />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "suggestions"}
            aria-hidden={activeSection !== "suggestions"}
          >
            {visitedSections.has("suggestions") && (
              <AdminErrorBoundary sectionName="Mix Suggestions">
                <AdminSuggestionManagement
                  onSuggestionsChanged={handleStatsRefresh}
                />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "social-media"}
            aria-hidden={activeSection !== "social-media"}
          >
            {visitedSections.has("social-media") && (
              <AdminErrorBoundary sectionName="Social Media">
                <AdminSocialMediaManagement />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "users"}
            aria-hidden={activeSection !== "users"}
          >
            {visitedSections.has("users") && (
              <AdminErrorBoundary sectionName="User Management">
                <AdminUserManagement />
              </AdminErrorBoundary>
            )}
          </div>

          <div
            className="admin-panel"
            hidden={activeSection !== "announcements"}
            aria-hidden={activeSection !== "announcements"}
          >
            {visitedSections.has("announcements") && (
              <AdminErrorBoundary sectionName="Announcements">
                <AdminAnnouncementManagement />
              </AdminErrorBoundary>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
