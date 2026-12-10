import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AuthContext, type AuthStatus } from "./AuthContext";
import {
  clearDjangoSession,
  DjangoApiError,
  getAccessTokenExpiry,
  getDjangoSessionGeneration,
  loginWithDjango,
  logoutFromDjango,
  refreshAndVerifyOwner,
  StaleDjangoSessionError,
  subscribeSessionExpired,
  type DjangoUser,
} from "../lib/djangoAuth";

const TRANSIENT_REFRESH_RETRY_MS = 30_000;

function isAuthOrOwnerError(error: unknown): boolean {
  if (error instanceof DjangoApiError) {
    return error.status === 400 || error.status === 401 || error.status === 403;
  }
  return (
    error instanceof Error &&
    error.message === "This account is not authorized to access the dashboard."
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DjangoUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("unauthenticated");
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState(0);
  const authOperationId = useRef(0);
  const statusRef = useRef<AuthStatus>(status);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    return subscribeSessionExpired((message) => {
      if (statusRef.current !== "authenticated") {
        return;
      }
      authOperationId.current += 1;
      clearDjangoSession();
      setUser(null);
      setLogoutNotice(message);
      setStatus("unauthenticated");
    });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const operationId = ++authOperationId.current;
    setStatus("checking");
    setLogoutNotice(null);
    try {
      const verifiedUser = await loginWithDjango(email, password);
      if (operationId !== authOperationId.current) {
        return;
      }
      setUser(verifiedUser);
      setSessionVersion((version) => version + 1);
      setStatus("authenticated");
    } catch (error) {
      if (operationId === authOperationId.current) {
        clearDjangoSession();
        setUser(null);
        setStatus("unauthenticated");
      }
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    const operationId = ++authOperationId.current;
    const generation = getDjangoSessionGeneration();
    setStatus("checking");
    setLogoutNotice(null);
    try {
      await logoutFromDjango(generation);
    } catch (error) {
      if (operationId === authOperationId.current) {
        const detail =
          error instanceof Error ? ` ${error.message}` : "";
        setLogoutNotice(
          `You have been signed out on this device, but the API could not confirm token revocation.${detail}`,
        );
      }
    } finally {
      if (operationId === authOperationId.current) {
        clearDjangoSession();
        setUser(null);
        setStatus("unauthenticated");
      }
    }
  }, []);

  useEffect(() => {
    if (status !== "authenticated") {
      return;
    }

    let expiry: number | null;
    try {
      expiry = getAccessTokenExpiry();
    } catch {
      expiry = null;
    }
    if (expiry === null) {
      return;
    }

    const generation = getDjangoSessionGeneration();
    let cancelled = false;
    let timeoutId: number;

    const scheduleRefresh = (delayMs: number) => {
      timeoutId = window.setTimeout(() => {
        if (cancelled || generation !== getDjangoSessionGeneration()) {
          return;
        }
        const operationId = authOperationId.current;
        void refreshAndVerifyOwner(generation)
          .then((verifiedUser) => {
            if (
              cancelled ||
              operationId !== authOperationId.current ||
              generation !== getDjangoSessionGeneration()
            ) {
              return;
            }
            setUser(verifiedUser);
            setSessionVersion((version) => version + 1);
          })
          .catch((error: unknown) => {
            if (
              cancelled ||
              operationId !== authOperationId.current ||
              error instanceof StaleDjangoSessionError
            ) {
              return;
            }
            if (isAuthOrOwnerError(error)) {
              clearDjangoSession(generation);
              setUser(null);
              setLogoutNotice(
                error instanceof Error
                  ? error.message
                  : "Your session could not be verified. Please sign in again.",
              );
              setStatus("unauthenticated");
              return;
            }
            scheduleRefresh(TRANSIENT_REFRESH_RETRY_MS);
          });
      }, delayMs);
    };

    const refreshDelay = Math.max(expiry - Date.now() - 60_000, 0);
    scheduleRefresh(refreshDelay);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [sessionVersion, status]);

  const clearLogoutNotice = useCallback(() => setLogoutNotice(null), []);
  const value = useMemo(
    () => ({
      user,
      status,
      logoutNotice,
      login,
      logout,
      clearLogoutNotice,
    }),
    [clearLogoutNotice, login, logout, logoutNotice, status, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
