"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";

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
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setAppointments([]);
    setStatus("");
    const query = new URLSearchParams({ scope: "admin", ...(doctorId && { doctorId }) });
    fetch(`/api/appointments?${query}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAppointments(data);
        } else {
          setStatus(data.error || "Unable to load appointments.");
        }
      })
      .catch(() => { if (!controller.signal.aborted) setStatus("Unable to load appointments."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [doctorId]);

  const updateAppointment = async (id: string, nextStatus: string, expectedStatus: string) => {
    const res = await fetch("/api/appointments?scope=admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus, expectedStatus }),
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
      <DashboardTopbar role="Admin" />
      <div className="dashboard-layout">
        <Sidebar role="admin" />
        <section className="dashboard-main">
          <h1 className="mb-5 text-2xl font-bold">{doctorId ? "Doctor Appointments" : "All Appointments"}</h1>
          {doctorId && <Link href="/admin/appointments" className="outline-button compact-button mb-4">All appointments</Link>}
          {status ? <p className="form-status error">{status}</p> : null}
          <div className="table-card">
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
                {!loading && appointments.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No appointments found.</td>
                  </tr>
                ) : null}
                {appointments.map((appointment, index) => (
                    <tr key={appointment._id}>
                      <td>{index + 1}</td>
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
                              title="Approve"
                            >
                              ✓
                            </button>
                            <button
                              className="round-action"
                              type="button"
                              onClick={() => updateAppointment(appointment._id, "rejected", appointment.status)}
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
        </section>
      </div>
    </main>
  );
}
