"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import Navbar from "../../components/navbar";

export default function DoctorLoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });
    const toastId = toast.loading("Signing in...");
    const nextPath = new URLSearchParams(window.location.search).get("next");

    try {
      const res = await fetch("/api/doctors/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus({ type: "error", message: data.error || "Unable to login." });
        toast.error(data.error || "Unable to login.", { id: toastId });
        return;
      }

      localStorage.setItem("doctorToken", data.token);
      localStorage.setItem("doctorEmail", data.doctor.email);
      toast.success("Welcome back, doctor.", { id: toastId });
      window.location.href = nextPath || "/doctor/dashboard";
    } catch {
      setStatus({ type: "error", message: "Unable to login." });
      toast.error("Unable to login.", { id: toastId });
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
            <h1>Doctor Login</h1>
            <p>Sign in to manage appointments and profile settings.</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Email</span>
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                required
              />
            </label>
            <label className="auth-field">
              <span>Password</span>
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required
              />
            </label>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button className="primary-button auth-submit" type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Login"}
            </button>
          </form>

          <p className="auth-footer">
            Need a doctor account? <a href="/doctor/signup">Create one</a>
          </p>
        </div>
      </section>
    </main>
  );
}
