import { Navigate } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";

export default function ProtectedRoute({
  children,
}: {
  children: ReactNode;
}) {
  const { status } = useAuth();

  if (status === "checking") {
    return (
      <div role="status" aria-live="polite">
        Verifying your session…
      </div>
    );
  }

  return status === "authenticated" ? (
    children
  ) : (
    <Navigate to="/login" replace />
  );
}