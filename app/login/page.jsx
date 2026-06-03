"use client";

import { useState } from "react";
import Navbar from "../components/navbar";

const roles = [
  { id: "patient", label: "Patient" },
  { id: "doctor", label: "Doctor" },
  { id: "admin", label: "Admin" },
];

export default function LoginPage() {
  const [role, setRole] = useState("patient");
  const [createAccount, setCreateAccount] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });
    const nextPath = new URLSearchParams(window.location.search).get("next");

    const endpoint =
      role === "admin"
        ? "/api/admin/login"
        : role === "doctor"
        ? "/api/doctors/login"
        : "/api/users";
    const method = role === "patient" && !createAccount ? "PUT" : "POST";
    const body = createAccount
      ? form
      : { email: form.email, password: form.password };

    try {
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (res.ok) {
        if (role === "admin") {
          localStorage.setItem("adminToken", data.token);
          window.location.href = nextPath || "/admin/dashboard";
          return;
        }

        if (role === "doctor") {
          localStorage.setItem("doctorToken", data.token);
          localStorage.setItem("doctorEmail", data.doctor.email);
          window.location.href = nextPath || "/doctor/dashboard";
          return;
        }

        if (!createAccount) {
          localStorage.setItem("userEmail", data.email);
          window.location.href = nextPath || "/appointments";
          return;
        }
        setStatus({ type: "success", message: "Account created successfully." });
        setCreateAccount(false);
      } else {
        setStatus({ type: "error", message: data.error || "Something went wrong." });
      }
    } catch {
      setStatus({ type: "error", message: "Something went wrong. Please try again." });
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
            <div className="login-tabs" role="tablist" aria-label="Login role">
              {roles.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={role === item.id ? "active" : ""}
                  onClick={() => {
                    setRole(item.id);
                    setCreateAccount(false);
                    setStatus({ type: "", message: "" });
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <h1>
              {createAccount
                ? "Create Account"
                : `${role.charAt(0).toUpperCase()}${role.slice(1)} Login`}
            </h1>
            <p>
              {createAccount
                ? "Please sign up to book appointment"
                : role === "patient"
                ? "Please log in to book appointment"
                : `Please log in to open the ${role} panel`}
            </p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {createAccount && role === "patient" ? (
              <label className="auth-field">
                <span>Full Name</span>
                <input name="name" value={form.name} onChange={handleChange} required />
              </label>
            ) : null}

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

            {status.message ? (
              <p className={`form-status ${status.type}`}>{status.message}</p>
            ) : null}

            <button type="submit" className="primary-button auth-submit" disabled={loading}>
              {loading ? "Please wait..." : createAccount ? "Create account" : "Login"}
            </button>
          </form>

          <p className="auth-footer">
            {role === "patient" ? (
              <>
                {createAccount ? "Already have an account? " : "Create an new account? "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => setCreateAccount((value) => !value)}
                >
                  {createAccount ? "Login here" : "Click here"}
                </button>
              </>
            ) : (
              <span>
                Switch tabs above for patient, doctor, or admin access.
                {role === "doctor" ? <> Need an account? <a href="/doctor/signup">Doctor signup</a></> : null}
              </span>
            )}
          </p>
        </div>
      </section>
    </main>
  );
}
