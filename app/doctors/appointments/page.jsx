"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";

export default function Appointments() {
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
          setStatus(data.error || "Unable to load appointments.");
        }
      })
      .catch(() => setStatus("Unable to load appointments."))
      .finally(() => setLoading(false));
  }, []);

  const updateAppointment = async (id, nextStatus, expectedStatus) => {
    const res = await fetch("/api/appointments?scope=doctor", {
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
      <DashboardTopbar role="Doctor" />
      <div className="dashboard-layout">
        <Sidebar />
        <section className="dashboard-main">
          <h1 className="mb-5 text-2xl font-bold">All Appointments</h1>
          {status ? <p className="form-status error mb-5">{status}</p> : null}
          <div className="table-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Patient</th>
                  <th>Payment</th>
                  <th>Age</th>
                  <th>Date & Time</th>
                  <th>Fees</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7}>Loading appointments...</td>
                  </tr>
                ) : null}
                {!loading && appointments.length === 0 ? (
                  <tr>
                    <td colSpan={7}>No appointments found.</td>
                  </tr>
                ) : null}
                {appointments.map((appointment, index) => {
                  const fees = appointment.fees || "$50";

                  return (
                    <tr key={appointment._id}>
                      <td>{index + 1}</td>
                      <td>
                        <span className="person-cell">
                          <span className="mini-avatar">
                            <Image src="/image3.png" alt="" width={40} height={40} />
                          </span>
                          {appointment.name}
                        </span>
                      </td>
                      <td><span className="pill">CASH</span></td>
                      <td>-</td>
                      <td>{appointment.date}, {appointment.time}</td>
                      <td>{fees}</td>
                      <td>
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
                        ) : appointment.status === "approved" ? (
                          <button
                            className="outline-button compact-button rounded-md"
                            type="button"
                            onClick={() => updateAppointment(appointment._id, "completed", appointment.status)}
                          >
                            Complete
                          </button>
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
