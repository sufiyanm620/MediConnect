"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";

export default function Profile() {
  const [doctor, setDoctor] = useState(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/doctors/me")
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setStatus(data.error);
          return;
        }

        setDoctor(data);
      })
      .catch(() => setStatus("Unable to load doctor profile."));
  }, []);

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Doctor" />
      <div className="dashboard-layout">
        <Sidebar />
        <section className="dashboard-main">
          {status ? <p className="form-status error mb-5">{status}</p> : null}
          {!doctor && !status ? <p>Loading profile...</p> : null}
          {doctor ? (
            <div className="doctor-profile-card">
              <Image src={doctor.image || "/doctor.png"} alt={doctor.name} width={360} height={360} />
              <div className="doctor-profile-details">
                <h1 className="mb-2 text-4xl font-bold">{doctor.name}</h1>
                <p className="mb-5 text-xl text-[#555b66]">
                  {doctor.degree} - {doctor.specialization} <span className="pill">{doctor.experience} Years</span>
                </p>
                <p className="mb-3 font-bold">About :</p>
                <p className="profile-copy">{doctor.focus}</p>
                <p className="fee-line">Appointment fee: {doctor.fees}</p>
                <p className="mt-5">
                  <strong>Address:</strong> {doctor.address?.[0] || "Not added"}
                  <br />
                  <span className="ml-[72px]">{doctor.address?.[1] || ""}</span>
                </p>
                <label className="checkbox-row mt-7">
                  <input type="checkbox" checked={doctor.availability === "Available"} readOnly /> Available
                </label>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
