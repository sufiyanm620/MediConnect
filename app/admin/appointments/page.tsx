"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { LoadError, PageControls, requestJson, useListPage } from "../../components/list-page";

type Appointment = {
  _id: string;
  doctor: string;
  name: string;
  email: string;
  date: string;
  time: string;
  doctorImage?: string;
  status: string;
  legacyDoctorMatch?: boolean;
  archived?: boolean;
};

export default function AdminAppointments() {
  return <Suspense fallback={<p>Loading appointments...</p>}><AppointmentsTable /></Suspense>;
}

function AppointmentsTable() {
  const doctorId = useSearchParams().get("doctorId");
  const page = useListPage<Appointment>(`/api/appointments?${new URLSearchParams({ scope: "admin", ...(doctorId && { doctorId }) })}`);
  const { items: appointments, loading } = page;
  const [status, setStatus] = useState("");

  const updateAppointment = async (id: string, nextStatus: string, expectedStatus: string) => {
    setStatus("");
    try {
    await requestJson("/api/appointments?scope=admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus, expectedStatus }),
    });

    page.refresh();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to update appointment.");
    }
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Admin" />
      <div className="dashboard-layout">
        <Sidebar role="admin" />
        <section className="dashboard-main">
          <h1 className="mb-5 text-2xl font-bold">{doctorId ? "Doctor Appointments" : "All Appointments"}</h1>
          {doctorId && <Link href="/admin/appointments" className="outline-button compact-button mb-4">All appointments</Link>}
          {status ? <p className="form-status error">{status}</p> : null}
          <LoadError {...page} />
          <div className="table-card appointment-table-scroll" role="region" aria-label="Admin appointment table" tabIndex={0}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Patient</th>
                  <th>Date & Time</th>
                  <th>Doctor</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5}>Loading appointments...</td>
                  </tr>
                ) : null}
                {!loading && !page.error && appointments.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No appointments found.</td>
                  </tr>
                ) : null}
                {appointments.map((appointment, index) => (
                    <tr key={appointment._id}>
                      <td>{(page.number - 1) * 25 + index + 1}</td>
                      <td>
                        <span className="person-cell">
                          <span className="mini-avatar">
                            <Image src="/image10.png" alt="" width={40} height={40} />
                          </span>
                          {appointment.name}
                        </span>
                      </td>
                      <td>{appointment.date}, {appointment.time}</td>
                      <td>
                        <span className="person-cell">
                          <span className="mini-avatar">
                            <Image src={appointment.doctorImage || "/doctor.png"} alt="" width={40} height={40} />
                          </span>
                          {appointment.doctor}
                        </span>
                        {appointment.legacyDoctorMatch && <p>Possible legacy match</p>}
                      </td>
                      <td>
                        {appointment.status === "pending" && !appointment.legacyDoctorMatch && !appointment.archived ? (
                          <span className="flex gap-2">
                            <button
                              className="round-action"
                              type="button"
                              onClick={() => updateAppointment(appointment._id, "approved", appointment.status)}
                              aria-label="Approve"
                              title="Approve"
                            >
                              ✓
                            </button>
                            <button
                              className="round-action"
                              type="button"
                              onClick={() => updateAppointment(appointment._id, "rejected", appointment.status)}
                              aria-label="Reject"
                              title="Reject"
                            >
                              ×
                            </button>
                          </span>
                        ) : (
                          <span className={`status-pill ${appointment.status}`}>
                            {appointment.archived ? `${appointment.status} (archived)` : appointment.status}
                          </span>
                        )}
                        {doctorId && !appointment.legacyDoctorMatch && !appointment.archived && ["pending", "approved"].includes(appointment.status) && (
                          <button type="button" className="outline-button compact-button" onClick={() => {
                            if (window.confirm("Cancel this appointment?")) {
                              updateAppointment(appointment._id, "cancelled", appointment.status);
                            }
                          }}>Cancel appointment</button>
                        )}
                      </td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PageControls {...page} />
        </section>
      </div>
    </main>
  );
}
