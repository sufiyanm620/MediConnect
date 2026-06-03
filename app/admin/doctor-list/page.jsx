"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";

export default function DoctorList() {
  const [doctors, setDoctors] = useState([]);
  const [status, setStatus] = useState({ type: "", message: "" });

  useEffect(() => {
    fetch("/api/doctors")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setDoctors(data);
        } else {
          setStatus({ type: "error", message: data.error || "Unable to load doctors." });
        }
      })
      .catch(() => setStatus({ type: "error", message: "Unable to load doctors." }));
  }, []);

  const toggleAvailability = async (doctor) => {
    const nextAvailability =
      doctor.availability === "Available" ? "Unavailable" : "Available";

    const res = await fetch("/api/doctors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: doctor._id, availability: nextAvailability }),
    });

    if (!res.ok) {
      const data = await res.json();
      setStatus({ type: "error", message: data.error || "Unable to update doctor." });
      return;
    }

    setStatus({ type: "success", message: `${doctor.name} availability updated.` });
    setDoctors((items) =>
      items.map((item) =>
        item._id === doctor._id ? { ...item, availability: nextAvailability } : item
      )
    );
  };

  const deleteDoctor = async (doctor) => {
    const confirmed = window.confirm(
      `Delete ${doctor.name}? This action cannot be undone.`
    );

    if (!confirmed) {
      setStatus({ type: "", message: "Doctor deletion cancelled." });
      return;
    }

    const res = await fetch(`/api/doctors/${doctor._id}`, {
      method: "DELETE",
    });

    if (!res.ok) {
      const data = await res.json();
      setStatus({ type: "error", message: data.error || "Unable to delete doctor." });
      return;
    }

    setDoctors((items) => items.filter((item) => item._id !== doctor._id));
    setStatus({ type: "success", message: `${doctor.name} deleted successfully.` });
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Admin" />
      <div className="dashboard-layout">
        <Sidebar role="admin" />
        <section className="dashboard-main">
          {status.message ? (
            <p className={`form-status ${status.type}`}>{status.message}</p>
          ) : null}
          <div className="doctor-admin-grid">
            {doctors.map((doctor) => (
              <article className="doctor-admin-card" key={doctor.slug}>
                <Image src={doctor.image} alt={doctor.name} width={320} height={260} />
                <div>
                  <h3>{doctor.name}</h3>
                  <p>{doctor.specialization}</p>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={doctor.availability === "Available"}
                      onChange={() => toggleAvailability(doctor)}
                    /> Available
                  </label>
                  <button
                    className="danger-button rounded-md mt-3"
                    type="button"
                    onClick={() => deleteDoctor(doctor)}
                  >
                    Delete doctor
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
