"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";
import { LoadError, PageControls, requestJson, useListPage } from "../components/list-page";
import { ProfilePhoto } from "../components/profile-photo";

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
  const [activeTab, setActiveTab] = useState("upcoming");
  const page = useListPage<Appointment>(`/api/appointments?scope=patient&tab=${activeTab}`);
  const { items: filteredAppointments, loading } = page;
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [rating, setRating] = useState("");
  const [review, setReview] = useState("");
  const [status, setStatus] = useState("");

  const cancelAppointment = async (id: string, expectedStatus: string) => {
    const toastId = toast.loading("Cancelling appointment...");
    setStatus("");
    try {
    await requestJson("/api/appointments?scope=patient", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "cancelled", expectedStatus }),
    });

    page.refresh();
    toast.success("Appointment cancelled.", { id: toastId });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to cancel appointment.";
      setStatus(message);
      toast.error(message, { id: toastId });
    }
  };

  const saveReview = async () => {
    if (!selected || !rating) return;

    const toastId = toast.loading("Saving private feedback...");
    try {
    await requestJson("/api/appointments?scope=patient", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selected._id, rating: Number(rating), review }),
    });
    page.refresh();
    toast.success("Private feedback saved.", { id: toastId });
    setSelected(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save private feedback.", { id: toastId });
    }
  };

  return (
    <main>
      <Navbar />

      <section className="page-shell section-block">
        <h1 className="mb-6 text-2xl font-semibold text-[#f8fbff]">My appointments</h1>
        {status ? <p className="form-status error">{status}</p> : null}
        <LoadError {...page} />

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
        {!loading && !page.error && filteredAppointments.length === 0 ? (
          <p className="form-status">No {activeTab} appointments found.</p>
        ) : null}

        <div>
          {filteredAppointments.map((appointment) => {
            const date = appointment.appointmentDate || appointment.date;
            const time = appointment.appointmentTime || appointment.time;
            const isActive = activeTab === "upcoming";

            return (
              <article className="appointment-row" key={appointment._id}>
                <ProfilePhoto
                  src={appointment.doctorImage || "/doctor.png"}
                  alt={appointment.doctor}
                  width={180}
                  height={180}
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
                      setRating(appointment.rating == null ? "" : String(appointment.rating));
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
        <PageControls {...page} />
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
                <p>This feedback is saved to your appointment history and is not published on the doctor profile.</p>
                <label className="auth-field">
                  <span id="appointment-feedback-rating">Rating</span>
                  <select aria-labelledby="appointment-feedback-rating" value={rating} onChange={(event) => setRating(event.target.value)}>
                    <option value="">Select a rating</option>
                    {[5, 4, 3, 2, 1].map((value) => (
                      <option key={value} value={value}>{value} stars</option>
                    ))}
                  </select>
                </label>
                <label className="auth-field">
                  <span>Private feedback (optional)</span>
                  <textarea value={review} onChange={(event) => setReview(event.target.value)} />
                </label>
                <button className="primary-button auth-submit" type="button" onClick={saveReview} disabled={!rating}>
                  Save private feedback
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
