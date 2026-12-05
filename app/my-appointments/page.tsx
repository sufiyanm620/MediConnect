"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";

interface Appointment {
  _id: string;
  doctor: string;
  name: string;
  email: string;
  date: string;
  time: string;
  appointmentDate?: string;
  appointmentTime?: string;
  doctorSpecialization?: string;
  doctorImage?: string;
  symptoms: string;
  status: string;
  rating?: number;
  review?: string;
}

const tabs = [
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled / Rejected" },
];

export default function MyAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [activeTab, setActiveTab] = useState("upcoming");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [rating, setRating] = useState("5");
  const [review, setReview] = useState("");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/appointments?scope=patient")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAppointments(data);
        } else {
          setStatus(data.error || "Unable to load appointments.");
        }
      })
      .catch(() => setStatus("Unable to load appointments."))
      .finally(() => setLoading(false));
  }, []);

  const filteredAppointments = useMemo(
    () =>
      appointments.filter((appointment) => {
        if (activeTab === "completed") return appointment.status === "completed";
        if (activeTab === "cancelled") return ["cancelled", "rejected"].includes(appointment.status);
        return !["completed", "cancelled", "rejected"].includes(appointment.status);
      }),
    [activeTab, appointments]
  );

  const cancelAppointment = async (id: string, expectedStatus: string) => {
    const toastId = toast.loading("Cancelling appointment...");
    const res = await fetch("/api/appointments?scope=patient", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "cancelled", expectedStatus }),
    });

    if (!res.ok) {
      const data = await res.json();
      setStatus(data.error || "Unable to cancel appointment.");
      toast.error(data.error || "Unable to cancel appointment.", { id: toastId });
      return;
    }

    setAppointments((items) =>
      items.map((item) => (item._id === id ? { ...item, status: "cancelled" } : item))
    );
    toast.success("Appointment cancelled.", { id: toastId });
  };

  const saveReview = async () => {
    if (!selected) return;

    const toastId = toast.loading("Saving review...");
    const res = await fetch("/api/appointments?scope=patient", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selected._id, rating: Number(rating), review }),
    });
    const data = await res.json();

    if (!res.ok) {
      toast.error(data.error || "Unable to save review.", { id: toastId });
      return;
    }

    setAppointments((items) =>
      items.map((item) =>
        item._id === selected._id ? { ...item, rating: Number(rating), review } : item
      )
    );
    toast.success("Review saved.", { id: toastId });
    setSelected(null);
  };

  return (
    <main>
      <Navbar />

      <section className="page-shell section-block">
        <h1 className="mb-6 text-2xl font-semibold text-[#f8fbff]">My appointments</h1>
        {status ? <p className="form-status error">{status}</p> : null}

        <div className="login-tabs mb-6 w-fit" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={activeTab === tab.id ? "active" : ""}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? <p className="form-status">Loading appointments...</p> : null}
        {!loading && filteredAppointments.length === 0 ? (
          <p className="form-status">No {activeTab} appointments found.</p>
        ) : null}

        <div>
          {filteredAppointments.map((appointment) => {
            const date = appointment.appointmentDate || appointment.date;
            const time = appointment.appointmentTime || appointment.time;
            const isActive = activeTab === "upcoming";

            return (
              <article className="appointment-row" key={appointment._id}>
                <Image
                  src={appointment.doctorImage || "/doctor.png"}
                  alt={appointment.doctor}
                  width={180}
                  height={180}
                  unoptimized={Boolean(appointment.doctorImage?.startsWith("http"))}
                />
                <div>
                  <h2 className="text-xl font-bold">{appointment.doctor}</h2>
                  <p className="text-[#9fb0c7]">{appointment.doctorSpecialization || "Doctor"}</p>
                  <p className="mt-2">
                    <strong>Date & Time:</strong> {date} | {time}
                  </p>
                  <span className={`status-pill ${appointment.status}`}>{appointment.status}</span>
                </div>
                <div className="appointment-actions">
                  <button
                    className="outline-button compact-button rounded-md"
                    type="button"
                    onClick={() => {
                      setSelected(appointment);
                      setRating(String(appointment.rating || 5));
                      setReview(appointment.review || "");
                    }}
                  >
                    Details
                  </button>
                  {isActive ? (
                    <button
                      className="danger-button rounded-md"
                      type="button"
                      onClick={() => cancelAppointment(appointment._id, appointment.status)}
                    >
                      Cancel appointment
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {selected ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <div className="glass-card w-full max-w-xl p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white">{selected.doctor}</h2>
                <p className="text-[#9fb0c7]">{selected.appointmentDate || selected.date} · {selected.appointmentTime || selected.time}</p>
              </div>
              <button className="outline-button compact-button" type="button" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
            <p className="mt-4 text-[#cbd5e1]">{selected.symptoms || "General consultation"}</p>
            <span className={`status-pill ${selected.status}`}>{selected.status}</span>
            {selected.status === "completed" ? (
              <div className="auth-form mt-5">
                <label className="auth-field">
                  <span>Rating</span>
                  <select value={rating} onChange={(event) => setRating(event.target.value)}>
                    {[5, 4, 3, 2, 1].map((value) => (
                      <option key={value} value={value}>{value} stars</option>
                    ))}
                  </select>
                </label>
                <label className="auth-field">
                  <span>Review</span>
                  <textarea value={review} onChange={(event) => setReview(event.target.value)} />
                </label>
                <button className="primary-button auth-submit" type="button" onClick={saveReview}>
                  Save review
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <Footer />
    </main>
  );
}
