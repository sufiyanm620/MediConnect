"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import toast from "react-hot-toast";
import Footer from "../../../components/Footer";
import Navbar from "../../../components/navbar";
import { nextClinicDates, slotMinutes } from "../../../../lib/appointment-slots";
import type { Doctor } from "../../../../lib/doctors";

type BookingDoctor = Doctor & {
  _id?: string;
  availabilityTimings?: string;
};

type Availability = {
  date: string;
  clinicDate: string;
  slots: string[];
  elapsedSlots: string[];
  bookedSlots: string[];
};

function groupSlots(slots: string[]) {
  return [
    { label: "Morning", slots: slots.filter((slot) => (slotMinutes(slot) ?? 0) < 12 * 60) },
    {
      label: "Afternoon",
      slots: slots.filter((slot) => {
        const minutes = slotMinutes(slot) ?? 0;
        return minutes >= 12 * 60 && minutes < 17 * 60;
      }),
    },
    { label: "Evening", slots: slots.filter((slot) => (slotMinutes(slot) ?? 0) >= 17 * 60) },
  ];
}

export default function BookPage() {
  const params = useParams<{ slug: string }>();
  const [doctor, setDoctor] = useState<BookingDoctor | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    date: "",
    time: "",
    symptoms: "General consultation",
  });
  const [loading, setLoading] = useState(false);
  const [availability, setAvailability] = useState<{ key: string; data?: Availability; error?: string }>();
  const [clinicDate, setClinicDate] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [status, setStatus] = useState({ type: "", message: "" });
  const [showBooking, setShowBooking] = useState(false);
  const [doctorError, setDoctorError] = useState("");
  const slotDoctor = doctor?.canBook ? doctor._id || doctor.name : undefined;
  const availabilityKey = JSON.stringify([params.slug, slotDoctor, form.date, refresh]);
  const result = availability?.key === availabilityKey ? availability : undefined;
  const data = result?.data;
  const dateOptions = useMemo(() => nextClinicDates(clinicDate), [clinicDate]);
  const slots = data?.slots;
  const slotGroups = useMemo(() => groupSlots(slots || []), [slots]);
  const openSlots = data?.slots.filter((slot) => !data.bookedSlots.includes(slot) && !data.elapsedSlots.includes(slot)) || [];
  const selected = openSlots.includes(form.time) ? form.time : openSlots[0];

  useEffect(() => {
    const controller = new AbortController();
    setDoctor(null);
    setDoctorError("");
    fetch(`/api/doctors/${encodeURIComponent(params.slug)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 404 ? "Doctor not found." : "Unable to load doctor.");
        const profile = await response.json();
        if (!controller.signal.aborted) setDoctor(profile);
      })
      .catch((error) => { if (!controller.signal.aborted) setDoctorError(error.message || "Unable to load doctor."); });
    return () => controller.abort();
  }, [params.slug]);

  useEffect(() => {
    if (!slotDoctor) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ scope: "patient", slotDoctor, slotDate: form.date });
    fetch(`/api/appointments?${query}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const current = await response.json();
        if (!response.ok) throw new Error(current.error || "Unable to load time slots.");
        if (!controller.signal.aborted) {
          setAvailability({ key: availabilityKey, data: current });
          setClinicDate(current.clinicDate);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setAvailability({ key: availabilityKey, error: error.message || "Unable to load time slots." });
      });
    return () => controller.abort();
  }, [slotDoctor, availabilityKey, form.date]);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!doctor || !data || !selected || loading) return;

    setLoading(true);
    setStatus({ type: "", message: "" });
    const toastId = toast.loading("Booking appointment...");

    try {
      const res = await fetch("/api/appointments?scope=patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          date: data.date,
          time: selected,
          doctor: doctor.name,
          doctorId: doctor._id,
          status: "pending",
        }),
      });
      const response = await res.json();

      if (res.ok) {
        setStatus({ type: "success", message: "Appointment booked successfully." });
        toast.success("Appointment booked successfully.", { id: toastId });
      } else {
        setStatus({ type: "error", message: response.error || "Something went wrong." });
        toast.error(response.error || "Something went wrong.", { id: toastId });
      }
      if (res.ok || res.status === 409 || res.status === 400) setRefresh((value) => value + 1);
    } catch {
      setStatus({ type: "error", message: "Server error. Please try again." });
      toast.error("Server error. Please try again.", { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main>
      <Navbar />
      <section className="page-shell auth-center">
        <div className="auth-form-card">
          <div className="auth-form-header">
            <h1>Reserve Visit</h1>
            <p>{doctor ? `${doctor.name} - ${doctor.specialization}` : "Loading doctor..."}</p>
            {doctor ? (
              <p>{doctor.availability || "Available"} · {doctor.fees} · {doctor.availabilityTimings || "09:00 AM - 05:00 PM"}</p>
            ) : null}
          </div>

          {doctorError ? (
            <p className="form-status error" role="alert">{doctorError}</p>
          ) : !doctor ? (
            <p className="form-status">Loading doctor...</p>
          ) : !doctor.canBook ? (
            <p className="form-status">Not available for booking.</p>
          ) : !showBooking ? (
            <button type="button" className="primary-button auth-submit" onClick={() => setShowBooking(true)}>
              Book Appointment
            </button>
          ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Full Name</span>
              <input name="name" value={form.name} onChange={handleChange} required />
            </label>
            <label className="auth-field">
              <span>Email</span>
              <input name="email" type="email" value={form.email} onChange={handleChange} required />
            </label>
            <div className="auth-field" role="group" aria-label="Date">
              <span>Date</span>
              <div className="slot-scroll">
                {dateOptions.map((date) => (
                  <button
                    key={date}
                    type="button"
                    className={(form.date || clinicDate) === date ? "primary-button rounded-md" : "outline-button compact-button rounded-md"}
                    onClick={() => {
                      setStatus({ type: "", message: "" });
                      setForm((current) => ({ ...current, date, time: "" }));
                    }}
                  >
                    {new Date(date).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", day: "numeric" })}
                  </button>
                ))}
              </div>
            </div>
            <div className="auth-field" role="group" aria-label="Time slot">
              <span>Slot</span>
              {!result && <p className="form-status" role="status">Checking availability...</p>}
              {result?.error && <p className="form-status error" role="alert">{result.error}</p>}
              {result?.error && (
                <button type="button" className="outline-button" onClick={() => {
                  setForm((current) => ({ ...current, date: "", time: "" }));
                  setRefresh((value) => value + 1);
                }}>Reload availability</button>
              )}
              {data && openSlots.length === 0 && <p className="form-status">No remaining slots for this date.</p>}
              <div className="slot-group-list">
                {slotGroups.map((group) => (
                  <div className="slot-group" key={group.label}>
                    <p className="mb-2 text-sm text-[#9fb0c7]">{group.label}</p>
                    <div className="slot-scroll">
                      {group.slots.map((slot) => {
                        const isBooked = data?.bookedSlots.includes(slot);
                        const elapsed = data?.elapsedSlots.includes(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={isBooked || elapsed}
                            className={
                              isBooked || elapsed
                                ? "outline-button compact-button rounded-md opacity-50"
                                : selected === slot
                                ? "primary-button rounded-md"
                                : "outline-button compact-button rounded-md"
                            }
                            onClick={() => setForm((current) => ({ ...current, time: slot }))}
                          >
                            {slot}{isBooked ? " - Filled" : elapsed ? " - Elapsed" : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <label className="auth-field">
              <span>Reason</span>
              <textarea name="symptoms" value={form.symptoms} onChange={handleChange} required />
            </label>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button type="submit" className="primary-button auth-submit" disabled={loading || !selected}>
              {loading ? "Booking slot..." : "Confirm appointment"}
            </button>
          </form>
          )}
        </div>
      </section>
      <Footer />
    </main>
  );
}
