"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { doctors } from "../../../lib/doctors";

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    doctors: 0,
    appointments: 0,
    patients: 0,
    latestBookings: [],
  });
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/admin/stats")
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setStatus(data.error);
          return;
        }

        setStats(data);
      })
      .catch(() => setStatus("Unable to load dashboard stats."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Admin" />
      <div className="dashboard-layout">
        <Sidebar role="admin" />
        <section className="dashboard-main">
          {status ? <p className="form-status error">{status}</p> : null}
          {loading ? <p className="form-status">Loading admin dashboard...</p> : null}
          <div className="metric-grid">
            <article className="metric-card">
              <span className="metric-icon">+</span>
              <div><strong>{stats.doctors}</strong><span>Doctors</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">A</span>
              <div><strong>{stats.appointments}</strong><span>Appointments</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">P</span>
              <div><strong>{stats.patients}</strong><span>Patients</span></div>
            </article>
          </div>

          <section className="panel-card">
            <div className="panel-title">Latest Bookings</div>
            <div className="booking-list">
              {stats.latestBookings.length === 0 ? (
                <p>No bookings yet.</p>
              ) : null}
              {stats.latestBookings.map((booking) => {
                const doctor = doctors.find((entry) => entry.name === booking.doctor) || doctors[0];
                return (
                  <article className="booking-row" key={booking._id}>
                    <span className="mini-avatar">
                      <Image src={doctor.image} alt="" width={40} height={40} />
                    </span>
                    <div>
                      <strong>{booking.doctor}</strong>
                      <span>{booking.name} - {booking.date}, {booking.time}</span>
                    </div>
                    {booking.status === "pending" ? (
                      <span className="status-pill pending">pending</span>
                    ) : (
                      <span className={`status-pill ${booking.status}`}>{booking.status}</span>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}
