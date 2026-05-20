"use client";

import Image from "next/image";
import { useState } from "react";
import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { specialties } from "../../../lib/doctors";

export default function AddDoctor() {
  const [form, setForm] = useState({
    name: "",
    specialization: "General physician",
    email: "",
    degree: "MBBS",
    password: "",
    addressLine1: "",
    addressLine2: "",
    experience: "1",
    fees: "$50",
    focus: "",
    location: "",
    image: "/doctor.png",
  });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });

    try {
      const res = await fetch("/api/doctors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          experience: Number(form.experience),
          address: [form.addressLine1, form.addressLine2],
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus({ type: "error", message: data.error || "Unable to add doctor." });
        return;
      }

      setStatus({ type: "success", message: "Doctor added successfully." });
      setForm({
        name: "",
        specialization: "General physician",
        email: "",
        degree: "MBBS",
        password: "",
        addressLine1: "",
        addressLine2: "",
        experience: "1",
        fees: "$50",
        focus: "",
        location: "",
        image: "/doctor.png",
      });
    } catch {
      setStatus({ type: "error", message: "Unable to add doctor." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Admin" />
      <div className="dashboard-layout">
        <Sidebar role="admin" />
        <section className="dashboard-main">
          <h1 className="mb-5 text-2xl font-bold">Add Doctor</h1>
          <form className="admin-form-card" onSubmit={handleSubmit}>
            <div className="upload-row">
              <span className="upload-preview">
                <Image src="/image10.png" alt="" width={74} height={74} />
              </span>
              <span>Upload doctor<br />picture</span>
            </div>

            <div className="form-grid">
              <label className="auth-field">
                <span>Your name</span>
                <input name="name" value={form.name} onChange={handleChange} placeholder="Name" required />
              </label>
              <label className="auth-field">
                <span>Speciality</span>
                <select name="specialization" value={form.specialization} onChange={handleChange}>
                  {specialties.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              <label className="auth-field">
                <span>Doctor Email</span>
                <input name="email" value={form.email} onChange={handleChange} placeholder="Email" type="email" />
              </label>
              <label className="auth-field">
                <span>Degree</span>
                <input name="degree" value={form.degree} onChange={handleChange} placeholder="Degree" />
              </label>
              <label className="auth-field">
                <span>Set Password</span>
                <input name="password" value={form.password} onChange={handleChange} placeholder="Password" type="password" />
              </label>
              <label className="auth-field">
                <span>Address</span>
                <input name="addressLine1" value={form.addressLine1} onChange={handleChange} placeholder="Address 1" required />
                <input name="addressLine2" value={form.addressLine2} onChange={handleChange} placeholder="Address 2" />
              </label>
              <label className="auth-field">
                <span>Experience</span>
                <select name="experience" value={form.experience} onChange={handleChange}>
                  <option value="1">1 Year</option>
                  <option value="2">2 Years</option>
                  <option value="4">4 Years</option>
                  <option value="6">6 Years</option>
                  <option value="8">8 Years</option>
                </select>
              </label>
              <label className="auth-field">
                <span>Fees</span>
                <input name="fees" value={form.fees} onChange={handleChange} placeholder="Doctor fees" required />
              </label>
              <label className="auth-field">
                <span>Location</span>
                <input name="location" value={form.location} onChange={handleChange} placeholder="City" />
              </label>
              <label className="auth-field wide-field">
                <span>About Doctor</span>
                <textarea name="focus" value={form.focus} onChange={handleChange} placeholder="write about doctor" />
              </label>
            </div>

            {status.message ? <p className={`form-status ${status.type}`}>{status.message}</p> : null}

            <button className="primary-button mt-7 rounded-md" type="submit" disabled={loading}>
              {loading ? "Adding..." : "Add doctor"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
