"use client";

import { useState } from "react";
import Navbar from "../components/navbar";

export default function SignupPage() {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (res.ok) {
        setStatus({ type: "success", message: "Account created successfully." });
        setForm({ name: "", email: "", password: "" });
      } else {
        setStatus({ type: "error", message: data.error || "We could not create your account." });
      }
    } catch {
      setStatus({ type: "error", message: "Something went wrong." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <Navbar />
      <section className="page-shell auth-center">
        <div className="auth-form-card">
          <div className="auth-form-header">
            <h1>Create Account</h1>
            <p>Please sign up to book appointment</p>
          </div>

          <form className="auth-form" onSubmit={handleSignup}>
            <label className="auth-field">
              <span>Full Name</span>
              <input name="name" value={form.name} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Email</span>
              <input name="email" type="email" value={form.email} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Password</span>
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                required
              />
            </label>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button type="submit" className="primary-button auth-submit" disabled={loading}>
              {loading ? "Creating..." : "Create account"}
            </button>
          </form>

          <p className="auth-footer">
            Already have an account? <a href="/login">Login here</a>
          </p>
        </div>
      </section>
    </main>
  );
}
