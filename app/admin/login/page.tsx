"use client";

import { useState } from "react";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });
  const [adminMode, setAdminMode] = useState(false);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();

      if (res.ok) {
        window.location.href = "/admin/dashboard";
      } else {
        setStatus({ type: "error", message: data.error || "Invalid credentials." });
      }
    } catch {
      setStatus({ type: "error", message: "Unable to sign in right now." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="page-shell auth-center">
        <div className="auth-form-card">
          <div className="auth-form-header text-center">
            <h1>
              <span className="text-[#0f8b8d]">{adminMode ? "Admin" : "Doctor"}</span> Login
            </h1>
          </div>

          <form className="auth-form" onSubmit={handleLogin}>
            <label className="auth-field">
              <span>Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="auth-field">
              <span>Password</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button type="submit" className="primary-button auth-submit" disabled={loading}>
              {loading ? "Checking..." : "Login"}
            </button>
          </form>

          <p className="auth-footer">
            {adminMode ? "Doctor Login? " : "Admin Login? "}
            <button type="button" className="underline" onClick={() => setAdminMode((value) => !value)}>
              Click here
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}
