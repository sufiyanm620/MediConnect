"use client";

import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import Footer from "../../../components/Footer";
import Navbar from "../../../components/navbar";
import { doctors } from "../../../../lib/doctors";

export default function BookPage() {
  const params = useParams<{ slug: string }>();
  const doctor = useMemo(
    () => doctors.find((entry) => entry.slug === params.slug) || doctors[0],
    [params.slug]
  );
  const [form, setForm] = useState({
    name: "",
    email: "",
    date: "5 Oct 2024",
    time: "12:00 PM",
    symptoms: "General consultation",
  });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });

    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, doctor: doctor.name, status: "pending" }),
      });
      const data = await res.json();

      if (res.ok) {
        localStorage.setItem("userEmail", form.email);
        setStatus({ type: "success", message: "Appointment booked successfully." });
      } else {
        setStatus({ type: "error", message: data.error || "Something went wrong." });
      }
    } catch {
      setStatus({ type: "error", message: "Server error. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main>
      <Navbar account />
      <section className="page-shell auth-center">
        <div className="auth-form-card">
          <div className="auth-form-header">
            <h1>Reserve Visit</h1>
            <p>{doctor.name} - {doctor.specialization}</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Full Name</span>
              <input name="name" value={form.name} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Email</span>
              <input name="email" type="email" value={form.email} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Date</span>
              <input name="date" value={form.date} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Time</span>
              <input name="time" value={form.time} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Reason</span>
              <textarea name="symptoms" value={form.symptoms} onChange={handleChange} required />
            </label>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button type="submit" className="primary-button auth-submit" disabled={loading}>
              {loading ? "Booking..." : "Confirm appointment"}
            </button>
          </form>
        </div>
      </section>
      <Footer />
    </main>
  );
}
