"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { doctors } from "../../../lib/doctors";

type Appointment = {
  _id: string;
  doctor: string;
  name: string;
  email: string;
  date: string;
  time: string;
  status: string;
};

export default function AdminAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/appointments")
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

  const updateAppointment = async (id: string, nextStatus: string) => {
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
      <DashboardTopbar role="Admin" />
      <div className="dashboard-layout">
        <Sidebar role="admin" />
        <section className="dashboard-main">
          <h1 className="mb-5 text-2xl font-bold">All Appointments</h1>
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
                {appointments.map((appointment, index) => {
                  const doctor =
                    doctors.find((entry) => entry.name === appointment.doctor) || doctors[0];
                  return (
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
                            <Image src={doctor.image} alt="" width={40} height={40} />
                          </span>
                          {appointment.doctor}
                        </span>
                      </td>
                      <td>
                        {appointment.status === "pending" ? (
                          <span className="flex gap-2">
                            <button
                              className="round-action"
                              type="button"
                              onClick={() => updateAppointment(appointment._id, "approved")}
                              title="Approve"
                            >
                              ✓
                            </button>
                            <button
                              className="round-action"
                              type="button"
                              onClick={() => updateAppointment(appointment._id, "rejected")}
                              title="Reject"
                            >
                              ×
                            </button>
                          </span>
                        ) : (
                          <span className={`status-pill ${appointment.status}`}>
                            {appointment.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
