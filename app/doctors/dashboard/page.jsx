"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";

export default function Dashboard() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/appointments?scope=doctor")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAppointments(data);
        } else {
          setStatus(data.error || "Unable to load doctor dashboard.");
        }
      })
      .catch(() => setStatus("Unable to load doctor dashboard."))
      .finally(() => setLoading(false));
  }, []);

  const metrics = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const currency = appointments.find((item) => item.fees)?.fees?.replace(/[\d\s.,]/g, "") || "$";
    const earningsTotal = appointments
      .filter((item) => item.status === "completed")
      .reduce((total, item) => total + (Number(String(item.fees || "").replace(/[^\d.]/g, "")) || 0), 0);
    const todayAppointments = appointments.filter(
      (item) => item.appointmentDate === today || item.date === today
    );
    const pending = appointments.filter((item) => item.status === "pending");
    const patients = new Set(appointments.map((item) => item.email));

    return {
      appointments: appointments.length,
      today: todayAppointments.length,
      pending: pending.length,
      patients: patients.size,
      earnings: `${currency}${earningsTotal}`,
    };
  }, [appointments]);

  const updateAppointment = async (id, nextStatus, expectedStatus) => {
    const toastId = toast.loading("Updating appointment...");
    const res = await fetch("/api/appointments?scope=doctor", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus, expectedStatus }),
    });

    if (!res.ok) {
      const data = await res.json();
      setStatus(data.error || "Unable to update appointment.");
      toast.error(data.error || "Unable to update appointment.", { id: toastId });
      return;
    }

    setAppointments((items) =>
      items.map((item) => (item._id === id ? { ...item, status: nextStatus } : item))
    );
    toast.success("Appointment updated.", { id: toastId });
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Doctor" />
      <div className="dashboard-layout">
        <Sidebar />
        <section className="dashboard-main">
          {status ? <p className="form-status error mb-5">{status}</p> : null}
          {loading ? <p className="form-status mb-5">Loading doctor dashboard...</p> : null}
          <div className="metric-grid">
            <article className="metric-card">
              <span className="metric-icon">A</span>
              <div><strong>{metrics.appointments}</strong><span>Total appointments</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">T</span>
              <div><strong>{metrics.today}</strong><span>Today</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">!</span>
              <div><strong>{metrics.pending}</strong><span>Pending</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">P</span>
              <div><strong>{metrics.patients}</strong><span>Patients</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">$</span>
              <div><strong>{metrics.earnings}</strong><span>Earnings</span></div>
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
                    <span>Booking on {appointment.appointmentDate || appointment.date} at {appointment.appointmentTime || appointment.time}</span>
                  </div>
                  {appointment.status === "pending" ? (
                    <span className="action-pair">
                      <button
                        className="round-action"
                        type="button"
                        onClick={() => updateAppointment(appointment._id, "rejected", appointment.status)}
                      >
                        ×
                      </button>
                      <button
                        className="round-action accept"
                        type="button"
                        onClick={() => updateAppointment(appointment._id, "approved", appointment.status)}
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

          <section className="panel-card mt-6">
            <div className="panel-title">Patient List</div>
            <div className="booking-list">
              {appointments.length === 0 ? <p className="p-6">No patients yet.</p> : null}
              {[...new Map(appointments.map((item) => [item.email, item])).values()].map((patient) => (
                <article className="booking-row" key={patient.email}>
                  <div>
                    <strong>{patient.name}</strong>
                    <span>{patient.email}</span>
                  </div>
                  <span className={`status-pill ${patient.status}`}>{patient.status}</span>
                </article>
              ))}
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}
