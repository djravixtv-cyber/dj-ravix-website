import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RefreshCw } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import {
  getAdminUser,
  getAdminUserActivity,
  getAdminUsers,
  StaleDjangoSessionError,
  updateAdminUserActiveStatus,
  type AdminUserAccount,
  type AdminUserActivity,
} from "../lib/djangoAuth";
import "./AdminUserManagement.css";

type UserStatusFilter = "all" | "active" | "inactive";
type UserRoleFilter = "all" | "staff" | "regular";

const PAGE_SIZE = 20;

function formatDateTime(value: string | null): string {
  if (!value) {
    return "Never";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  if (minutes > 0) {
    return `${minutes}m ${remainingSeconds}s`;
  }

  return `${remainingSeconds}s`;
}

export default function AdminUserManagement() {
  const { user: currentOwner } = useAuth();
  const [users, setUsers] = useState<AdminUserAccount[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>("all");
  const [roleFilter, setRoleFilter] = useState<UserRoleFilter>("all");

  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedUser, setSelectedUser] = useState<AdminUserAccount | null>(
    null,
  );
  const [userActivity, setUserActivity] = useState<AdminUserActivity | null>(
  null,
);
const [isLoadingActivity, setIsLoadingActivity] = useState(false);
const [activityError, setActivityError] = useState<string | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const refreshUsers = useCallback(async () => {
    setIsLoading(true);
    setListError(null);
    try {
      const data = await getAdminUsers({
        page,
        pageSize: PAGE_SIZE,
        search: appliedSearch,
        status: statusFilter,
        role: roleFilter,
      });
      setUsers(data.results);
      setTotalCount(data.count);
      setHasNext(data.next !== null);
      setHasPrevious(data.previous !== null);
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setListError(
          error instanceof Error ? error.message : "Could not load users.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [appliedSearch, page, roleFilter, statusFilter]);

  useEffect(() => {
    void Promise.resolve().then(refreshUsers);
  }, [refreshUsers]);

  useEffect(() => {
  if (!selectedUser) {
    setUserActivity(null);
    setActivityError(null);
    setIsLoadingActivity(false);
    return;
  }

  const userId = selectedUser.id;
  let isCurrent = true;

  setUserActivity(null);
  setActivityError(null);
  setIsLoadingActivity(true);

  async function loadActivity() {
    try {
      const activity = await getAdminUserActivity(userId);

      if (isCurrent) {
        setUserActivity(activity);
        setActivityError(null);
      }
    } catch (error) {
      if (isCurrent && !(error instanceof StaleDjangoSessionError)) {
        setActivityError(
          error instanceof Error
            ? error.message
            : "Could not load app activity.",
        );
      }
    } finally {
      if (isCurrent) {
        setIsLoadingActivity(false);
      }
    }
  }

  void loadActivity();

  const intervalId = window.setInterval(() => {
    void loadActivity();
  }, 20000);

  return () => {
    isCurrent = false;
    window.clearInterval(intervalId);
  };
}, [selectedUser?.id]);

  useEffect(() => {
    if (!selectedUser) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSaving) {
        setSelectedUser(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, selectedUser]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  }

  function isCurrentOwnerAccount(account: AdminUserAccount): boolean {
    if (!currentOwner) {
      return false;
    }
    return (
      account.id === currentOwner.id ||
      (Boolean(account.email) &&
        account.email.trim().toLowerCase() ===
          currentOwner.email.trim().toLowerCase())
    );
  }

  async function openUserDetails(account: AdminUserAccount) {
    setSelectedUser(account);
    setOperationError(null);
    setNotice(null);
    setIsLoadingDetail(true);
    try {
      const fresh = await getAdminUser(account.id);
      setSelectedUser(fresh);
      setUsers((current) =>
        current.map((item) => (item.id === fresh.id ? fresh : item)),
      );
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : "Could not load user details.",
        );
      }
    } finally {
      setIsLoadingDetail(false);
    }
  }

  async function handleToggleActive(account: AdminUserAccount) {
    if (isCurrentOwnerAccount(account) && account.is_active) {
      setOperationError("You cannot deactivate your own owner account.");
      return;
    }

    const nextActive = !account.is_active;
    const actionLabel = nextActive ? "Activate" : "Deactivate";
    if (
      !window.confirm(
        `${actionLabel} account for ${account.email || account.username}?`,
      )
    ) {
      return;
    }

    setIsSaving(true);
    setOperationError(null);
    setNotice(null);
    try {
      const updated = await updateAdminUserActiveStatus(account.id, nextActive);
      if (selectedUser?.id === updated.id) {
        setSelectedUser(updated);
      }
      await refreshUsers();
      setNotice(
        `Account ${updated.email || updated.username} is now ${
          updated.is_active ? "active" : "inactive"
        }.`,
      );
    } catch (error) {
      if (!(error instanceof StaleDjangoSessionError)) {
        setOperationError(
          error instanceof Error
            ? error.message
            : `Could not ${actionLabel.toLowerCase()} user account.`,
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <section
      className="user-management"
      aria-labelledby="user-management-title"
    >
      <div className="user-management__heading">
        <div>
          <h2 id="user-management-title">User Management</h2>
          <p>
            View registered accounts, inspect user details, and safely activate
            or deactivate non-owner accounts.
          </p>
        </div>
        <button
          type="button"
          className="user-management__button"
          onClick={() => void refreshUsers()}
          disabled={isLoading || isSaving}
        >
          <RefreshCw size={15} aria-hidden />
          <span>{isLoading ? "Refreshing…" : "Refresh"}</span>
        </button>
      </div>

      {notice && !selectedUser && (
        <p className="user-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && !selectedUser && (
        <p className="user-management__error" role="alert">
          {operationError}
        </p>
      )}

      {listError && (
        <div className="user-management__error" role="alert">
          <p>Could not load users: {listError}</p>
          <button
            type="button"
            className="user-management__button"
            onClick={() => void refreshUsers()}
            disabled={isLoading}
          >
            Retry
          </button>
        </div>
      )}

      <div className="user-management__controls">
        <form className="user-management__search" onSubmit={handleSearchSubmit}>
          <label>
            Search users
            <div className="user-management__search-row">
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Username, email, first or last name…"
              />
              <button
                type="submit"
                className="user-management__button user-management__button--primary"
                disabled={isLoading}
              >
                Search
              </button>
            </div>
          </label>
        </form>

        <label className="user-management__filter">
          Status
          <select
            value={statusFilter}
            onChange={(event) => {
              setPage(1);
              setStatusFilter(event.target.value as UserStatusFilter);
            }}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>

        <label className="user-management__filter">
          Role
          <select
            value={roleFilter}
            onChange={(event) => {
              setPage(1);
              setRoleFilter(event.target.value as UserRoleFilter);
            }}
          >
            <option value="all">All roles</option>
            <option value="staff">Staff / Admin</option>
            <option value="regular">Regular users</option>
          </select>
        </label>
      </div>

      {isLoading && users.length === 0 && (
        <p className="user-management__loading" role="status">
          Loading registered users…
        </p>
      )}

      <div className="user-management__table-wrap">
        <table className="user-management__table">
          <thead>
            <tr>
              <th scope="col">Username</th>
              <th scope="col">Email</th>
              <th scope="col">Registered</th>
              <th scope="col">Status</th>
              <th scope="col">App Status</th>
              <th scope="col">Role</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((account) => {
              const isSelf = isCurrentOwnerAccount(account);
              return (
                <tr key={account.id}>
                  <td data-label="Username">
                    <strong>{account.username}</strong>
                    {(account.first_name || account.last_name) && (
                      <span>
                        {[account.first_name, account.last_name]
                          .filter(Boolean)
                          .join(" ")}
                      </span>
                    )}
                  </td>
                  <td data-label="Email">{account.email || "No email"}</td>
                  <td data-label="Registered">
                    {formatDateTime(account.date_joined)}
                  </td>
                  <td data-label="Status">
                    <span
                      className={`user-management__badge ${
                        account.is_active
                          ? "user-management__badge--active"
                          : "user-management__badge--inactive"
                      }`}
                    >
                      {account.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td data-label="App Status">
                    <span
                      className={`user-management__badge ${
                        account.is_online
                          ? "user-management__badge--active"
                          : "user-management__badge--inactive"
                      }`}
                    >
                      {account.is_online ? "Online" : "Offline"}
                    </span>
                  </td>
                  <td data-label="Role">
                    <span
                      className={`user-management__badge ${
                        account.is_staff
                          ? "user-management__badge--staff"
                          : "user-management__badge--regular"
                      }`}
                    >
                      {account.is_staff ? "Staff" : "Regular"}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="user-management__actions">
                      <button
                        type="button"
                        className="user-management__button"
                        onClick={() => void openUserDetails(account)}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        className={`user-management__button ${
                          account.is_active
                            ? "user-management__button--danger"
                            : "user-management__button--primary"
                        }`}
                        onClick={() => void handleToggleActive(account)}
                        disabled={isSaving || (isSelf && account.is_active)}
                        title={
                          isSelf && account.is_active
                            ? "You cannot deactivate your own owner account."
                            : undefined
                        }
                      >
                        {account.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!isLoading && !listError && users.length === 0 && (
              <tr>
                <td colSpan={7} className="user-management__empty">
                  No users match the current search and filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="user-management__pagination">
        <span className="user-management__page-info">
          Showing page {page} of {totalPages} ({totalCount} total user
          {totalCount === 1 ? "" : "s"})
        </span>
        <div className="user-management__page-buttons">
          <button
            type="button"
            className="user-management__button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={!hasPrevious || isLoading}
          >
            Previous
          </button>
          <button
            type="button"
            className="user-management__button"
            onClick={() => setPage((current) => current + 1)}
            disabled={!hasNext || isLoading}
          >
            Next
          </button>
        </div>
      </div>

      {selectedUser && (
        <div
          className="user-details__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) {
              setSelectedUser(null);
            }
          }}
        >
          <section
            className="user-details"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-details-title"
          >
            <div className="user-details__heading">
              <h3 id="user-details-title">User Details</h3>
              <button
                type="button"
                className="user-management__button"
                onClick={() => setSelectedUser(null)}
                disabled={isSaving}
              >
                Close
              </button>
            </div>

            {isLoadingDetail && (
              <p className="user-management__loading" role="status">
                Refreshing user details…
              </p>
            )}
            {operationError && (
              <p className="user-management__error" role="alert">
                {operationError}
              </p>
            )}
            {notice && (
              <p className="user-management__notice" role="status">
                {notice}
              </p>
            )}

            <dl className="user-details__grid">
              <dt>User ID</dt>
              <dd>{selectedUser.id}</dd>
              <dt>Username</dt>
              <dd>{selectedUser.username}</dd>
              <dt>Email</dt>
              <dd>{selectedUser.email || "Not provided"}</dd>
              <dt>Name</dt>
              <dd>
                {[selectedUser.first_name, selectedUser.last_name]
                  .filter(Boolean)
                  .join(" ") || "Not provided"}
              </dd>
              <dt>Account Status</dt>
              <dd>
                <span
                  className={`user-management__badge ${
                    selectedUser.is_active
                      ? "user-management__badge--active"
                      : "user-management__badge--inactive"
                  }`}
                >
                  {selectedUser.is_active ? "Active" : "Inactive"}
                </span>
              </dd>
              <dt>Role</dt>
              <dd>
                <span
                  className={`user-management__badge ${
                    selectedUser.is_staff
                      ? "user-management__badge--staff"
                      : "user-management__badge--regular"
                  }`}
                >
                  {selectedUser.is_staff ? "Staff" : "Regular"}
                </span>
              </dd>
              <dt>Registered</dt>
              <dd>{formatDateTime(selectedUser.date_joined)}</dd>
              <dt>Last Login</dt>
              <dd>{formatDateTime(selectedUser.last_login)}</dd>
            </dl>

            <section
  className="user-activity"
  aria-labelledby="user-activity-title"
>
  <div className="user-activity__heading">
    <h4 id="user-activity-title">App Activity</h4>

    {userActivity && (
      <span
        className={`user-management__badge ${
          userActivity.is_online
            ? "user-management__badge--active"
            : "user-management__badge--inactive"
        }`}
      >
        {userActivity.is_online ? "Online" : "Offline"}
      </span>
    )}
  </div>

  {isLoadingActivity && !userActivity && (
    <p className="user-activity__message">Loading app activity…</p>
  )}

  {activityError && (
    <p className="user-activity__error" role="alert">
      {activityError}
    </p>
  )}

  {userActivity && (
    <>
      <dl className="user-activity__summary">
        <dt>Last Active</dt>
        <dd>{formatDateTime(userActivity.last_active)}</dd>

        <dt>Last Offline</dt>
        <dd>{formatDateTime(userActivity.last_offline)}</dd>

        <dt>Total Sessions</dt>
        <dd>{userActivity.total_sessions}</dd>

        <dt>Total Time Spent</dt>
        <dd>{formatDuration(userActivity.total_time_seconds)}</dd>
      </dl>

      <div className="user-activity__history">
        <h5>Session History</h5>

        {userActivity.sessions.length === 0 ? (
          <p>No app sessions recorded yet.</p>
        ) : (
          <ol>
            {userActivity.sessions.map((session) => (
              <li key={session.session_id}>
                <strong>
                  Started: {formatDateTime(session.started_at)}
                </strong>
                <span>
                  Ended: {formatDateTime(session.ended_at)}
                </span>
                <span>
                  Duration: {formatDuration(session.duration_seconds)}
                </span>
                {session.end_reason && (
                  <span>End reason: {session.end_reason}</span>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  )}
</section>

            <div className="user-details__footer">
              <button
                type="button"
                className={`user-management__button ${
                  selectedUser.is_active
                    ? "user-management__button--danger"
                    : "user-management__button--primary"
                }`}
                onClick={() => void handleToggleActive(selectedUser)}
                disabled={
                  isSaving ||
                  (isCurrentOwnerAccount(selectedUser) &&
                    selectedUser.is_active)
                }
              >
                {isSaving
                  ? "Updating…"
                  : selectedUser.is_active
                    ? "Deactivate Account"
                    : "Activate Account"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
