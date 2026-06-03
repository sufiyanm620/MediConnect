"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import Navbar from "../../components/navbar";
import { specialties } from "../../../lib/doctors";

export default function DoctorSignupPage() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    specialization: "General physician",
    experience: "1",
    fees: "$50",
  });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });
    const toastId = toast.loading("Creating doctor account...");

    try {
      const res = await fetch("/api/doctors/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          experience: Number(form.experience),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus({ type: "error", message: data.error || "Unable to create doctor account." });
        toast.error(data.error || "Unable to create doctor account.", { id: toastId });
        return;
      }

      localStorage.setItem("doctorToken", data.token);
      localStorage.setItem("doctorEmail", data.doctor.email);
      toast.success("Doctor account created.", { id: toastId });
      window.location.href = "/doctor/dashboard";
    } catch {
      setStatus({ type: "error", message: "Unable to create doctor account." });
      toast.error("Unable to create doctor account.", { id: toastId });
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
            <h1>Doctor Signup</h1>
            <p>Create a doctor workspace account.</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Full name</span>
              <input name="name" value={form.name} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Email</span>
              <input name="email" type="email" value={form.email} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Password</span>
              <input name="password" type="password" value={form.password} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Specialization</span>
              <select name="specialization" value={form.specialization} onChange={handleChange}>
                {specialties.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="auth-field">
              <span>Experience</span>
              <input name="experience" type="number" min="1" value={form.experience} onChange={handleChange} />
            </label>
            <label className="auth-field">
              <span>Fees</span>
              <input name="fees" value={form.fees} onChange={handleChange} required />
            </label>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button className="primary-button auth-submit" type="submit" disabled={loading}>
              {loading ? "Creating..." : "Create doctor account"}
            </button>
          </form>

          <p className="auth-footer">
            Already have a doctor account? <a href="/doctor/login">Login</a>
          </p>
        </div>
      </section>
    </main>
  );
}
