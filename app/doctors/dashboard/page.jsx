"use client";

import Image from "next/image";
import { useState } from "react";
import toast from "react-hot-toast";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { LoadError, PageControls, requestJson, useJsonResource, useListPage } from "../../components/list-page";

export default function Dashboard() {
  const [status, setStatus] = useState("");
  const dashboard = useJsonResource("/api/appointments?scope=doctor&view=dashboard");
  const patients = useListPage("/api/appointments?scope=doctor&view=patients&limit=10");
  const { metrics = {}, recent: appointments = [] } = dashboard.data || {};

  const updateAppointment = async (id, nextStatus, expectedStatus) => {
    const toastId = toast.loading("Updating appointment...");
    setStatus("");
    try {
    await requestJson("/api/appointments?scope=doctor", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus, expectedStatus }),
    });

    dashboard.refresh();
    patients.refresh();
    toast.success("Appointment updated.", { id: toastId });
    } catch (error) {
      setStatus(error.message);
      toast.error(error.message, { id: toastId });
    }
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Doctor" />
      <div className="dashboard-layout">
        <Sidebar />
        <section className="dashboard-main">
          {status ? <p className="form-status error mb-5">{status}</p> : null}
          <LoadError {...dashboard} />
          {dashboard.loading ? <p className="form-status mb-5">Loading doctor dashboard...</p> : null}
          <div className="metric-grid">
            <article className="metric-card">
              <span className="metric-icon">A</span>
              <div><strong>{metrics.appointments ?? "-"}</strong><span>Total appointments</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">T</span>
              <div><strong>{metrics.today ?? "-"}</strong><span>Today</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">!</span>
              <div><strong>{metrics.pending ?? "-"}</strong><span>Pending</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">P</span>
              <div><strong>{metrics.patients ?? "-"}</strong><span>Patients</span></div>
            </article>
            <article className="metric-card">
              <span className="metric-icon">$</span>
              <div><strong>{metrics.billed ?? "-"}</strong><span>Billed · {metrics.collected ?? "-"} collected</span></div>
            </article>
          </div>

          <section className="panel-card">
            <div className="panel-title">Latest Bookings</div>
            <div className="booking-list">
              {dashboard.data && appointments.length === 0 ? <p className="p-6">No appointments yet.</p> : null}
              {appointments.map((appointment) => (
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
              <LoadError {...patients} />
              {!patients.error && patients.items.length === 0 ? <p className="p-6">{patients.loading ? "Loading patients..." : "No patients yet."}</p> : null}
              {patients.items.map((patient) => (
                <article className="booking-row" key={patient.email}>
                  <div>
                    <strong>{patient.name}</strong>
                    <span>{patient.email}</span>
                  </div>
                  <span className={`status-pill ${patient.status}`}>{patient.status}</span>
                </article>
              ))}
            </div>
            <PageControls {...patients} />
          </section>
        </section>
      </div>
    </main>
  );
}
