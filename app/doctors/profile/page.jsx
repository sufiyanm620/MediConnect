"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";

export default function Profile() {
  const [doctor, setDoctor] = useState(null);
  const [saving, setSaving] = useState(false);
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

  const updateField = (key, value) => {
    setDoctor((current) => ({ ...current, [key]: value }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setStatus("");

    const res = await fetch("/api/doctors/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(doctor),
    });
    const data = await res.json();

    if (!res.ok) {
      setStatus(data.error || "Unable to update doctor profile.");
      setSaving(false);
      return;
    }

    setDoctor(data.doctor);
    setStatus("Profile updated.");
    setSaving(false);
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Doctor" />
      <div className="dashboard-layout">
        <Sidebar />
        <section className="dashboard-main">
          {status ? <p className={`form-status ${status.includes("updated") ? "success" : "error"} mb-5`}>{status}</p> : null}
          {!doctor && !status ? <p>Loading profile...</p> : null}
          {doctor ? (
            <form className="doctor-profile-card" onSubmit={saveProfile}>
              <Image src={doctor.image || "/doctor.png"} alt={doctor.name} width={360} height={360} />
              <div className="doctor-profile-details auth-form">
                <label className="auth-field">
                  <span>Name</span>
                  <input value={doctor.name || ""} onChange={(e) => updateField("name", e.target.value)} />
                </label>
                <label className="auth-field">
                  <span>Degree</span>
                  <input value={doctor.degree || ""} onChange={(e) => updateField("degree", e.target.value)} />
                </label>
                <label className="auth-field">
                  <span>Fees</span>
                  <input value={doctor.fees || ""} onChange={(e) => updateField("fees", e.target.value)} />
                </label>
                <label className="auth-field">
                  <span>About</span>
                  <textarea value={doctor.focus || ""} onChange={(e) => updateField("focus", e.target.value)} />
                </label>
                <label className="checkbox-row mt-3">
                  <input
                    type="checkbox"
                    checked={doctor.availability === "Available"}
                    onChange={(e) => updateField("availability", e.target.checked ? "Available" : "Unavailable")}
                  /> Available
                </label>
                <button className="primary-button auth-submit" type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save profile"}
                </button>
              </div>
            </form>
          ) : null}
        </section>
      </div>
    </main>
  );
}
