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
  getAccessTokenExpiry,
  getDjangoSessionGeneration,
  loginWithDjango,
  logoutFromDjango,
  refreshAndVerifyOwner,
  type DjangoUser,
} from "../lib/djangoAuth";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DjangoUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("unauthenticated");
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState(0);
  const authOperationId = useRef(0);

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

    const expiry = getAccessTokenExpiry();
    if (expiry === null) {
      return;
    }

    const generation = getDjangoSessionGeneration();
    const refreshDelay = Math.max(expiry - Date.now() - 60_000, 0);
    const timeoutId = window.setTimeout(() => {
      const operationId = ++authOperationId.current;
      setStatus("checking");
      void refreshAndVerifyOwner(generation)
        .then((verifiedUser) => {
          if (operationId !== authOperationId.current) {
            return;
          }
          setUser(verifiedUser);
          setSessionVersion((version) => version + 1);
          setStatus("authenticated");
        })
        .catch((error: unknown) => {
          if (operationId !== authOperationId.current) {
            return;
          }
          clearDjangoSession();
          setUser(null);
          setLogoutNotice(
            error instanceof Error
              ? `Your session could not be verified. ${error.message}`
              : "Your session could not be verified. Please sign in again.",
          );
          setStatus("unauthenticated");
        });
    }, refreshDelay);

    return () => window.clearTimeout(timeoutId);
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
