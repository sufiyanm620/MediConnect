"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { specialties } from "../../../lib/doctors";
import { verificationLabel } from "../../../lib/doctor-state";

export default function Profile() {
  const [doctor, setDoctor] = useState(null);
  const [preview, setPreview] = useState("");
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
        setPreview(data.image || "");
      })
      .catch(() => setStatus("Unable to load doctor profile."));
  }, []);

  const updateField = (key, value) => {
    setDoctor((current) => ({ ...current, [key]: value }));
  };

  const handleImage = async (file) => {
    if (!file) return;

    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

    if (!cloudName || !uploadPreset) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", uploadPreset);

    try {
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: "POST",
        body: formData,
      });
      const uploaded = await res.json();

      if (uploaded.secure_url) {
        updateField("image", uploaded.secure_url);
        setPreview(uploaded.secure_url);
      }
    } catch {
      toast.error("Image preview ready. Cloud upload skipped.");
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    const toastId = toast.loading("Saving profile...");

    const res = await fetch("/api/doctors/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(doctor),
    });
    const data = await res.json();

    if (!res.ok) {
      setStatus(data.error || "Unable to update doctor profile.");
      toast.error(data.error || "Unable to update profile.", { id: toastId });
      setSaving(false);
      return;
    }

    setDoctor(data.doctor);
    setPreview(data.doctor.image || "");
    setStatus("Profile updated.");
    toast.success("Profile updated.", { id: toastId });
    setSaving(false);
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Doctor" />
      <div className="dashboard-layout">
        <Sidebar />
        <section className="dashboard-main">
          {status ? (
            <p className={`form-status ${status.includes("updated") ? "success" : "error"} mb-5`}>
              {status}
            </p>
          ) : null}
          {!doctor && !status ? <p>Loading profile...</p> : null}
          {doctor ? (
            <form className="doctor-profile-card items-start gap-8" onSubmit={saveProfile}>
              <div className="profile-upload-card glass-card w-full max-w-[320px]">
                <Image
                  src={preview || "/doctor.png"}
                  alt={doctor.name || "Doctor"}
                  width={260}
                  height={260}
                  className="rounded-md object-cover"
                  unoptimized={Boolean(preview?.startsWith("blob:") || preview?.startsWith("http"))}
                />
                <label className="outline-button compact-button cursor-pointer">
                  Upload photo
                  <input
                    className="hidden"
                    type="file"
                    accept="image/*"
                    onChange={(event) => handleImage(event.target.files?.[0])}
                  />
                </label>
              </div>

              <div className="doctor-profile-details auth-form grid w-full gap-4 md:grid-cols-2">
                <p className="form-status md:col-span-2">{verificationLabel(doctor.verification)}</p>
                <label className="auth-field">
                  <span>Name</span>
                  <input value={doctor.name || ""} onChange={(e) => updateField("name", e.target.value)} />
                </label>
                <label className="auth-field">
                  <span>Specialization</span>
                  <select
                    value={doctor.specialization || ""}
                    onChange={(e) => updateField("specialization", e.target.value)}
                  >
                    {specialties.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label className="auth-field">
                  <span>Experience</span>
                  <input
                    type="number"
                    min="1"
                    value={doctor.experience || 1}
                    onChange={(e) => updateField("experience", Number(e.target.value))}
                  />
                </label>
                <label className="auth-field">
                  <span>Fees</span>
                  <input value={doctor.fees || ""} onChange={(e) => updateField("fees", e.target.value)} />
                </label>
                <label className="auth-field">
                  <span>Availability</span>
                  <select
                    value={doctor.availability || "Available"}
                    onChange={(e) => updateField("availability", e.target.value)}
                  >
                    <option value="Available">Available</option>
                    <option value="Unavailable">Unavailable</option>
                  </select>
                </label>
                <label className="auth-field">
                  <span>Availability timings</span>
                  <input
                    value={doctor.availabilityTimings || ""}
                    onChange={(e) => updateField("availabilityTimings", e.target.value)}
                  />
                </label>
                <label className="auth-field md:col-span-2">
                  <span>Profile image URL</span>
                  <input value={doctor.image || ""} onChange={(e) => updateField("image", e.target.value)} />
                </label>
                <label className="auth-field md:col-span-2">
                  <span>About</span>
                  <textarea value={doctor.focus || ""} onChange={(e) => updateField("focus", e.target.value)} />
                </label>
                <button className="primary-button auth-submit md:col-span-2" type="submit" disabled={saving}>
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
