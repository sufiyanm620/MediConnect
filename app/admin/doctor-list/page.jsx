"use client";

import Link from "next/link";
import { useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { verificationLabel } from "../../../lib/doctor-state";
import { LoadError, PageControls, useListPage } from "../../components/list-page";
import { ProfilePhoto } from "../../components/profile-photo";

const labels = { verify: "Approve listing", suspend: "Suspend", reinstate: "Reinstate", archive: "Archive" };

export default function DoctorList() {
  const page = useListPage("/api/admin/doctors");
  const [status, setStatus] = useState({ type: "", message: "" });
  const [pending, setPending] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const updateDoctor = async (doctor, body) => {
    setBusy(true);
    setStatus({ type: "", message: "" });
    try {
      const res = await fetch(`/api/doctors/${doctor._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update doctor.");
      page.refresh();
      setPending(null);
      setStatus({ type: "success", message: `${doctor.name} updated.` });
    } catch (error) {
      setStatus({ type: "error", message: error.message || "Unable to update doctor." });
    } finally {
      setBusy(false);
    }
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
          <LoadError {...page} />
          {!page.error && !page.items.length && <p className="form-status">{page.loading ? "Loading doctors..." : "No doctors found."}</p>}
          <div className="doctor-admin-grid">
            {page.items.map((doctor) => (
              <article className="doctor-admin-card" key={doctor._id}>
                <ProfilePhoto src={doctor.image} alt={doctor.name} width={320} height={260} />
                <div>
                  <h3>{doctor.name}</h3>
                  <p>{doctor.specialization}</p>
                  <p>{verificationLabel(doctor.verification)}</p>
                  <p className="capitalize">Account: {doctor.account}</p>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={doctor.availability === "Available"}
                      disabled={busy}
                      onChange={(event) => updateDoctor(doctor, { availability: event.target.checked ? "Available" : "Unavailable" })}
                    /> Available
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(doctor.account === "active"
                      ? [...(doctor.verification === "verified" ? [] : ["verify"]), "suspend", "archive"]
                      : doctor.account === "suspended" ? ["reinstate", "archive"] : ["reinstate"]
                    ).map((action) => (
                      <button className="outline-button compact-button" type="button" key={action} disabled={busy}
                        onClick={() => { setPending({ id: doctor._id, action }); setReason(""); }}>
                        {labels[action]}
                      </button>
                    ))}
                    <Link href={`/admin/appointments?doctorId=${encodeURIComponent(doctor._id)}`} className="outline-button compact-button">
                      View appointments
                    </Link>
                  </div>
                  {pending?.id === doctor._id && (
                    <form className="auth-form mt-3" onSubmit={(event) => {
                      event.preventDefault();
                      updateDoctor(doctor, { action: pending.action, reason });
                    }}>
                      {pending.action === "verify" && <p>Listing approval does not confirm a medical licence.</p>}
                      <label className="auth-field">
                        <span>Reason for {labels[pending.action].toLowerCase()}</span>
                        <textarea value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={500} />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button className="primary-button" type="submit" disabled={busy || !reason.trim()}>Confirm {labels[pending.action].toLowerCase()}</button>
                        <button className="outline-button compact-button" type="button" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
                      </div>
                    </form>
                  )}
                </div>
              </article>
            ))}
          </div>
          <PageControls {...page} />
        </section>
      </div>
    </main>
  );
}
