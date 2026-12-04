"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import toast from "react-hot-toast";
import Footer from "../../../components/Footer";
import Navbar from "../../../components/navbar";
import { generateTimeSlots } from "../../../../lib/appointment-slots";
import type { Doctor } from "../../../../lib/doctors";

const today = new Date().toISOString().slice(0, 10);

const dateOptions = Array.from({ length: 30 }, (_, index) => {
  const date = new Date();
  date.setDate(date.getDate() + index);
  return date.toISOString().slice(0, 10);
});

type BookingDoctor = Doctor & {
  _id?: string;
  availabilityTimings?: string;
};

function slotToMinutes(slot: string) {
  const match = slot.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

  if (!match) return 0;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  if (period === "PM" && hours < 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

function groupSlots(slots: string[]) {
  return [
    { label: "Morning", slots: slots.filter((slot) => slotToMinutes(slot) < 12 * 60) },
    {
      label: "Afternoon",
      slots: slots.filter((slot) => {
        const minutes = slotToMinutes(slot);
        return minutes >= 12 * 60 && minutes < 17 * 60;
      }),
    },
    { label: "Evening", slots: slots.filter((slot) => slotToMinutes(slot) >= 17 * 60) },
  ];
}

export default function BookPage() {
  const params = useParams<{ slug: string }>();
  const [doctor, setDoctor] = useState<BookingDoctor | null>(null);
  const timeSlots = useMemo(
    () => generateTimeSlots(doctor?.availabilityTimings || "09:00 AM - 05:00 PM"),
    [doctor?.availabilityTimings]
  );
  const slotGroups = useMemo(() => groupSlots(timeSlots), [timeSlots]);
  const [form, setForm] = useState({
    name: "",
    email: "",
    date: today,
    time: timeSlots[0],
    symptoms: "General consultation",
  });
  const [loading, setLoading] = useState(false);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [status, setStatus] = useState({ type: "", message: "" });
  const [showBooking, setShowBooking] = useState(false);
  const [doctorLoaded, setDoctorLoaded] = useState(false);

  useEffect(() => {
    fetch(`/api/doctors/${params.slug}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.error) {
          setDoctor(data);
        }
      })
      .catch(() => setDoctor(null))
      .finally(() => setDoctorLoaded(true));
  }, [params.slug]);

  useEffect(() => {
    setForm((current) => ({
      ...current,
      time: timeSlots.includes(current.time) ? current.time : timeSlots[0],
    }));
  }, [timeSlots]);

  useEffect(() => {
    if (!doctor) return;

    const slotDoctor = doctor._id || doctor.name;
    fetch(`/api/appointments?scope=patient&slotDoctor=${encodeURIComponent(slotDoctor)}&slotDate=${form.date}`)
      .then((res) => res.json())
      .then((data) => setBookedSlots(Array.isArray(data.bookedSlots) ? data.bookedSlots : []))
      .catch(() => setBookedSlots([]));
  }, [doctor, form.date]);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!doctor) return;

    if (bookedSlots.includes(form.time)) {
      toast.error("This slot is already filled.");
      return;
    }

    setLoading(true);
    setStatus({ type: "", message: "" });
    const toastId = toast.loading("Booking appointment...");

    try {
      const res = await fetch("/api/appointments?scope=patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          doctor: doctor.name,
          doctorId: doctor._id,
          status: "pending",
        }),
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
            <p>{doctor ? `${doctor.name} - ${doctor.specialization}` : "Loading doctor..."}</p>
            {doctor ? (
              <p>{doctor.availability || "Available"} · {doctor.fees} · {doctor.availabilityTimings || "09:00 AM - 05:00 PM"}</p>
            ) : null}
          </div>

          {!doctorLoaded ? (
            <p className="form-status">Loading doctor...</p>
          ) : !doctor ? (
            <p className="form-status error">Doctor not found.</p>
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
            <label className="auth-field">
              <span>Date</span>
              <div className="slot-scroll">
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
            </label>
            <label className="auth-field">
              <span>Slot</span>
              <div className="slot-group-list">
                {slotGroups.map((group) => (
                  <div className="slot-group" key={group.label}>
                    <p className="mb-2 text-sm text-[#9fb0c7]">{group.label}</p>
                    <div className="slot-scroll">
                      {group.slots.map((slot) => {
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
                            {slot}{isBooked ? " - Filled" : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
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
          )}
        </div>
      </section>
      <Footer />
    </main>
  );
}
