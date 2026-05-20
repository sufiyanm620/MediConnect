"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";

export default function Dashboard() {
  const [appointments, setAppointments] = useState([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/appointments")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAppointments(data);
        } else {
          setStatus(data.error || "Unable to load doctor dashboard.");
        }
      })
      .catch(() => setStatus("Unable to load doctor dashboard."));
  }, []);

  const metrics = useMemo(() => {
    const billable = appointments.filter((item) =>
      ["approved", "completed"].includes(item.status)
    );
    const patients = new Set(appointments.map((item) => item.email));

    return {
      earnings: billable.length * 50,
      appointments: appointments.length,
      patients: patients.size,
    };
  }, [appointments]);

  const updateAppointment = async (id, nextStatus) => {
    const res = await fetch("/api/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus }),
    });

    if (!res.ok) {
      const data = await res.json();
      setStatus(data.error || "Unable to update appointment.");
      return;
    }

    setAppointments((items) =>
      items.map((item) => (item._id === id ? { ...item, status: nextStatus } : item))
    );
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Doctor" />
      <div className="dashboard-layout">
        <Sidebar />
        <section className="dashboard-main">
          {status ? <p className="form-status error mb-5">{status}</p> : null}
          <div className="metric-grid">
            <article className="metric-card">
              <span className="metric-icon">$</span>
              <div><strong>$ {metrics.earnings}</strong><span>Earnings</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">A</span>
              <div><strong>{metrics.appointments}</strong><span>Appointments</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">P</span>
              <div><strong>{metrics.patients}</strong><span>Patients</span></div>
            </article>
          </div>

          <section className="panel-card">
            <div className="panel-title">Latest Bookings</div>
            <div className="booking-list">
              {appointments.length === 0 ? <p className="p-6">No appointments yet.</p> : null}
              {appointments.slice(0, 5).map((appointment) => (
                <article className="booking-row" key={appointment._id}>
                  <span className="mini-avatar">
                    <Image src="/image3.png" alt="" width={40} height={40} />
                  </span>
                  <div>
                    <strong>{appointment.name}</strong>
                    <span>Booking on {appointment.date} at {appointment.time}</span>
                  </div>
                  {appointment.status === "pending" ? (
                    <span className="action-pair">
                      <button
                        className="round-action"
                        type="button"
                        onClick={() => updateAppointment(appointment._id, "rejected")}
                      >
                        ×
                      </button>
                      <button
                        className="round-action accept"
                        type="button"
                        onClick={() => updateAppointment(appointment._id, "approved")}
                      >
                        ✓
                      </button>
                    </span>
                  ) : (
                    <span className={`status-pill ${appointment.status}`}>
                      {appointment.status}
                    </span>
                  )}
                </article>
              ))}
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}
