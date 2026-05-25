"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import toast from "react-hot-toast";
import Footer from "../../../components/Footer";
import Navbar from "../../../components/navbar";
import { appointmentTimeSlots } from "../../../../lib/appointment-slots";
import { doctors } from "../../../../lib/doctors";

const today = new Date().toISOString().slice(0, 10);

const dateOptions = Array.from({ length: 7 }, (_, index) => {
  const date = new Date();
  date.setDate(date.getDate() + index);
  return date.toISOString().slice(0, 10);
});

export default function BookPage() {
  const params = useParams<{ slug: string }>();
  const doctor = useMemo(
    () => doctors.find((entry) => entry.slug === params.slug) || doctors[0],
    [params.slug]
  );
  const [form, setForm] = useState({
    name: "",
    email: "",
    date: today,
    time: appointmentTimeSlots[0],
    symptoms: "General consultation",
  });
  const [loading, setLoading] = useState(false);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [status, setStatus] = useState({ type: "", message: "" });

  useEffect(() => {
    fetch(`/api/appointments?slotDoctor=${encodeURIComponent(doctor.name)}&slotDate=${form.date}`)
      .then((res) => res.json())
      .then((data) => setBookedSlots(Array.isArray(data.bookedSlots) ? data.bookedSlots : []))
      .catch(() => setBookedSlots([]));
  }, [doctor.name, form.date]);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (bookedSlots.includes(form.time)) {
      toast.error("This slot is already filled.");
      return;
    }

    setLoading(true);
    setStatus({ type: "", message: "" });
    const toastId = toast.loading("Booking appointment...");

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
        toast.success("Appointment booked successfully.", { id: toastId });
      } else {
        setStatus({ type: "error", message: data.error || "Something went wrong." });
        toast.error(data.error || "Something went wrong.", { id: toastId });
      }
    } catch {
      setStatus({ type: "error", message: "Server error. Please try again." });
      toast.error("Server error. Please try again.", { id: toastId });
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
            <p>{doctor.availability || "Available"} · {doctor.fees}</p>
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
              <div className="flex gap-3 overflow-x-auto pb-2">
                {dateOptions.map((date) => (
                  <button
                    key={date}
                    type="button"
                    className={form.date === date ? "primary-button rounded-md" : "outline-button compact-button rounded-md"}
                    onClick={() => setForm((current) => ({ ...current, date }))}
                  >
                    {new Date(date).toLocaleDateString("en-US", { weekday: "short", day: "numeric" })}
                  </button>
                ))}
              </div>
              <input name="date" type="date" min={today} value={form.date} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Slot</span>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {appointmentTimeSlots.map((slot) => (
                  (() => {
                    const isBooked = bookedSlots.includes(slot);
                    return (
                  <button
                    key={slot}
                    type="button"
                    disabled={isBooked}
                    className={
                      isBooked
                        ? "outline-button compact-button rounded-md opacity-50"
                        : form.time === slot
                        ? "primary-button rounded-md"
                        : "outline-button compact-button rounded-md"
                    }
                    onClick={() => setForm((current) => ({ ...current, time: slot }))}
                  >
                    {slot}{isBooked ? " · Filled" : ""}
                  </button>
                    );
                  })()
                ))}
              </div>
            </label>
            <label className="auth-field">
              <span>Reason</span>
              <textarea name="symptoms" value={form.symptoms} onChange={handleChange} required />
            </label>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button type="submit" className="primary-button auth-submit" disabled={loading}>
              {loading ? "Booking slot..." : "Confirm appointment"}
            </button>
          </form>
        </div>
      </section>
      <Footer />
    </main>
  );
}
