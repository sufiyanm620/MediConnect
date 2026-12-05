"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import toast from "react-hot-toast";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";
import { ProfilePhoto, useProfilePhoto } from "../components/profile-photo";

type ProfileForm = {
  name: string;
  email: string;
  phone: string;
  gender: string;
  bloodGroup: string;
  dob: string;
  address: string;
  medicalHistory: string;
  image: string;
};

const emptyProfile: ProfileForm = {
  name: "",
  email: "",
  phone: "",
  gender: "",
  bloodGroup: "",
  dob: "",
  address: "",
  medicalHistory: "",
  image: "",
};

export default function PatientProfilePage() {
  const [form, setForm] = useState<ProfileForm>(emptyProfile);
  const [original, setOriginal] = useState<ProfileForm>(emptyProfile);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const photo = useProfilePhoto("patient");
  const [savedImage, setSavedImage] = useState("");
  const [status, setStatus] = useState({ type: "", message: "" });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoaded(false);
    setStatus({ type: "", message: "" });
    fetch("/api/profile", { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.error) {
          setStatus({ type: "error", message: data.error });
          return;
        }

        const values = {
          name: data.name || "",
          email: data.email || "",
          phone: data.phone || "",
          gender: data.gender || "",
          bloodGroup: data.bloodGroup || "",
          dob: data.dob || "",
          address: data.address || "",
          medicalHistory: data.medicalHistory || "",
          image: data.image || "",
        };
        setForm(values);
        setOriginal(values);
        setLoaded(true);
        setSavedImage(data.image || "");
      })
      .catch(() => { if (!controller.signal.aborted) setStatus({ type: "error", message: "Unable to load profile." }); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [version]);

  const updateField = (key: keyof ProfileForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setStatus({ type: "", message: "" });
    const toastId = toast.loading("Saving profile...");

    const updates = Object.fromEntries((Object.keys(form) as (keyof ProfileForm)[])
      .filter((key) => form[key] !== original[key]).map((key) => [key, form[key]]));
    try {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const data = await res.json();

    if (!res.ok) {
      setStatus({ type: "error", message: data.error || "Unable to save profile." });
      toast.error(data.error || "Unable to save profile.", { id: toastId });
      return;
    }

    setStatus({ type: "success", message: "Profile updated." });
    setOriginal(form);
    setSavedImage(data.profile?.image || form.image);
    photo.clearPreview();
    toast.success("Profile updated.", { id: toastId });
    } catch {
      setStatus({ type: "error", message: "Unable to save profile. Please try again." });
      toast.error("Unable to save profile.", { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const initials = form.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "P";

  return (
    <main>
      <Navbar />
      <section className="page-shell section-block">
        <div className="dashboard-page-title">
          <p>Patient workspace</p>
          <h1>Profile settings</h1>
        </div>
        {loading ? <p>Loading profile...</p> : null}
        {!loading && !loaded && <p className="form-status error" role="alert">{status.message}{" "}<button type="button" className="outline-button compact-button" onClick={() => setVersion((value) => value + 1)}>Retry</button></p>}
        {loaded && (
        <div className="profile-layout items-start">
          <div className="glass-card profile-upload-card">
            {savedImage ? (
              <ProfilePhoto
                src={savedImage}
                alt={form.name || "Profile"}
                width={128}
                height={128}
                className="h-32 w-32 rounded-full object-cover"
              />
            ) : (
              <div className="profile-orb">{initials}</div>
            )}
            {photo.preview ? (
              <div className="text-center text-sm text-[#9fb0c7]">
                <span>Preview ready</span>
                <ProfilePhoto
                  src={photo.preview}
                  allowPreview
                  alt="Profile preview"
                  width={72}
                  height={72}
                  className="mx-auto mt-2 h-[72px] w-[72px] rounded-full object-cover"
                />
              </div>
            ) : null}
            <label className="outline-button compact-button cursor-pointer">
              Upload photo
              <input
                className="hidden"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={saving}
                onChange={(event) => { void photo.upload(event.target.files?.[0], (url) => updateField("image", url)); event.target.value = ""; }}
              />
            </label>
            {photo.uploading && <p role="status">Uploading photo...</p>}
            {photo.error && <p className="form-status error" role="alert">{photo.error}</p>}
            <p className="text-center text-sm text-[#6b7280]">{form.email}</p>
          </div>
          <form className="glass-card auth-form grid gap-4 p-6 md:grid-cols-2" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Full name</span>
              <input value={form.name} onChange={(e) => updateField("name", e.target.value)} required />
            </label>
            <label className="auth-field">
              <span>Email</span>
              <input value={form.email} disabled />
            </label>
            <label className="auth-field">
              <span>Phone</span>
              <input value={form.phone} onChange={(e) => updateField("phone", e.target.value)} />
            </label>
            <label className="auth-field">
              <span>Gender</span>
              <select value={form.gender} onChange={(e) => updateField("gender", e.target.value)}>
                <option value="">Select gender</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <label className="auth-field">
              <span>Blood group</span>
              <select value={form.bloodGroup} onChange={(e) => updateField("bloodGroup", e.target.value)}>
                <option value="">Select blood group</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((group) => (
                  <option key={group} value={group}>{group}</option>
                ))}
              </select>
            </label>
            <label className="auth-field">
              <span>Date of birth</span>
              <input type="date" value={form.dob} onChange={(e) => updateField("dob", e.target.value)} />
            </label>
            <label className="auth-field">
              <span>Profile image URL</span>
              <input value={form.image} onChange={(e) => updateField("image", e.target.value)} />
            </label>
            <label className="auth-field md:col-span-2">
              <span>Address</span>
              <textarea value={form.address} onChange={(e) => updateField("address", e.target.value)} />
            </label>
            <label className="auth-field md:col-span-2">
              <span>Medical history</span>
              <textarea
                value={form.medicalHistory}
                onChange={(e) => updateField("medicalHistory", e.target.value)}
              />
            </label>
            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}
            <button className="primary-button auth-submit sticky bottom-4 md:col-span-2" type="submit" disabled={saving || photo.uploading}>
              {saving ? "Saving..." : "Save profile"}
            </button>
          </form>
        </div>)}
      </section>
      <Footer />
    </main>
  );
}
