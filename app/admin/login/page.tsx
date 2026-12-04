"use client";

import { useState } from "react";
import { getLoginDestination } from "@/lib/role-routing";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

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
        const nextPath = new URLSearchParams(window.location.search).get("next");
        window.location.assign(getLoginDestination(nextPath, "admin", window.location.origin));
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
              <span className="text-[#0f8b8d]">Admin</span> Login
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

        </div>
      </section>
    </main>
  );
}
