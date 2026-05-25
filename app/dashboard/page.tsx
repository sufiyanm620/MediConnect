"use client";

import { useEffect, useMemo, useState } from "react";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";

type Appointment = {
  _id: string;
  doctor: string;
  date: string;
  time: string;
  status: string;
};

type Profile = {
  name?: string;
  email?: string;
  phone?: string;
  medicalHistory?: string;
};

export default function PatientDashboard() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/profile").then((res) => res.json()),
      fetch("/api/appointments").then((res) => res.json()),
    ])
      .then(([profileData, appointmentData]) => {
        if (profileData.error) {
          setStatus(profileData.error);
          return;
        }

        setProfile(profileData);
        setAppointments(Array.isArray(appointmentData) ? appointmentData : []);
      })
      .catch(() => setStatus("Unable to load dashboard."))
      .finally(() => setLoading(false));
  }, []);

  const upcoming = useMemo(
    () => appointments.filter((item) => !["cancelled", "rejected", "completed"].includes(item.status)),
    [appointments]
  );
  const history = useMemo(
    () => appointments.filter((item) => ["cancelled", "rejected", "completed"].includes(item.status)),
    [appointments]
  );
  const recent = useMemo(() => appointments.slice(0, 5), [appointments]);

  return (
    <main>
      <Navbar account />
      <section className="page-shell section-block">
        <div className="dashboard-page-title">
          <p>Patient workspace</p>
          <h1>Dashboard</h1>
        </div>
        {status ? <p className="form-status error">{status}</p> : null}
        {loading ? <p className="form-status">Loading dashboard...</p> : null}
        <div className="metric-grid">
          <article className="metric-card">
            <span className="metric-icon">A</span>
            <div><strong>{upcoming.length}</strong><span>Upcoming</span></div>
          </article>
          <article className="metric-card">
            <span className="metric-icon">H</span>
            <div><strong>{history.length}</strong><span>History</span></div>
          </article>
          <article className="metric-card">
            <span className="metric-icon">P</span>
            <div><strong>{profile?.name || "Patient"}</strong><span>{profile?.phone || "Profile"}</span></div>
          </article>
        </div>
        <section className="panel-card mt-6">
          <div className="panel-title">Upcoming appointments</div>
          <div className="booking-list">
            {upcoming.length === 0 ? <p className="p-6">No upcoming appointments.</p> : null}
            {upcoming.slice(0, 5).map((appointment) => (
              <article className="booking-row" key={appointment._id}>
                <div>
                  <strong>{appointment.doctor}</strong>
                  <span>{appointment.date}, {appointment.time}</span>
                </div>
                <span className={`status-pill ${appointment.status}`}>{appointment.status}</span>
              </article>
            ))}
          </div>
        </section>
        <section className="panel-card mt-6">
          <div className="panel-title">Recent appointments</div>
          <div className="booking-list">
            {!loading && recent.length === 0 ? <p className="p-6">No recent appointments.</p> : null}
            {recent.map((appointment) => (
              <article className="booking-row" key={appointment._id}>
                <div>
                  <strong>{appointment.doctor}</strong>
                  <span>{appointment.date}, {appointment.time}</span>
                </div>
                <span className={`status-pill ${appointment.status}`}>{appointment.status}</span>
              </article>
            ))}
          </div>
        </section>
        <section className="panel-card mt-6">
          <div className="panel-title">Profile summary</div>
          <p className="p-6">{profile?.medicalHistory || "No medical history added yet."}</p>
        </section>
      </section>
      <Footer />
    </main>
  );
}
