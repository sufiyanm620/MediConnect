"use client";

import Footer from "../components/Footer";
import Navbar from "../components/navbar";
import { LoadError, useJsonResource } from "../components/list-page";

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
  const profile = useJsonResource<Profile>("/api/profile");
  const dashboard = useJsonResource<{ metrics: { appointments: number; completed: number; upcoming: number }; upcoming: Appointment[]; recent: Appointment[] }>("/api/appointments?scope=patient&view=dashboard");
  const { metrics, upcoming = [], recent = [] } = dashboard.data || {};

  return (
    <main>
      <Navbar />
      <section className="page-shell section-block">
        <div className="dashboard-page-title">
          <p>Patient workspace</p>
          <h1>Dashboard</h1>
        </div>
        <LoadError {...dashboard} />
        {dashboard.loading ? <p className="form-status">Loading dashboard...</p> : null}
        <div className="metric-grid">
          <article className="metric-card">
            <span className="metric-icon">A</span>
            <div><strong>{metrics?.appointments ?? "-"}</strong><span>Total appointments</span></div>
          </article>
          <article className="metric-card">
            <span className="metric-icon">✓</span>
            <div><strong>{metrics?.completed ?? "-"}</strong><span>Completed</span></div>
          </article>
          <article className="metric-card">
            <span className="metric-icon">U</span>
            <div><strong>{metrics?.upcoming ?? "-"}</strong><span>Upcoming</span></div>
          </article>
        </div>
        <section className="panel-card mt-6">
          <div className="panel-title">Upcoming appointments</div>
          <div className="booking-list">
            {dashboard.data && upcoming.length === 0 ? <p className="p-6">No upcoming appointments.</p> : null}
            {upcoming.map((appointment) => (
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
            {dashboard.data && recent.length === 0 ? <p className="p-6">No recent appointments.</p> : null}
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
          <LoadError {...profile} />
          {!profile.error && <p className="p-6">{profile.loading ? "Loading profile..." : profile.data?.medicalHistory || "No medical history added yet."}</p>}
        </section>
      </section>
      <Footer />
    </main>
  );
}
