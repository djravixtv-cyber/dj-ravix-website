import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const navigate = useNavigate();
  const { login, logoutNotice, clearLogoutNotice } = useAuth();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await login(email, password);
      clearLogoutNotice();
      navigate("/admin", { replace: true });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Sign-in failed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        background: "#020617",
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          background: "rgba(255,255,255,.05)",
          padding: "40px",
          borderRadius: "20px",
          width: "min(350px, calc(100% - 32px))",
          color: "white",
        }}
      >
        <h2 style={{ color: "#00ffff" }}>DJ Ravix Admin Login</h2>

        <input
          type="email"
          autoComplete="username"
          required
          placeholder="Email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "12px",
            marginTop: "20px",
          }}
        />

        <input
          type="password"
          autoComplete="current-password"
          required
          placeholder="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "12px",
            marginTop: "12px",
          }}
        />

        {logoutNotice && (
          <p role="status" style={{ color: "#fbbf24", marginTop: "16px" }}>
            {logoutNotice}
          </p>
        )}

        {errorMessage && (
          <p role="alert" style={{ color: "#fca5a5", marginTop: "16px" }}>
            {errorMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          style={{
            marginTop: "20px",
            width: "100%",
            padding: "12px",
            background: "#00ffff",
            border: "none",
            cursor: isSubmitting ? "wait" : "pointer",
          }}
        >
          {isSubmitting ? "Signing in…" : "Login"}
        </button>
      </form>
    </div>
  );
}