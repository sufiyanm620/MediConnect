"use client";

import { useState } from "react";
import DoctorCard from "../components/doctor-card";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";
import { doctors, specialties } from "../../lib/doctors";

export default function DoctorsPage() {
  const [active, setActive] = useState("All");

  const filteredDoctors =
    active === "All"
      ? doctors
      : doctors.filter((doctor) => doctor.specialization === active);

  return (
    <main>
      <Navbar account />

      <section className="page-shell section-block">
        <p className="mb-6 text-[#4f5560]">
          Browse through the doctors specialist.
        </p>

        <div className="grid gap-8 lg:grid-cols-[230px_1fr]">
          <aside className="grid content-start gap-3">
            <button
              className={`outline-button justify-start rounded-md ${active === "All" ? "bg-[#eef2ff]" : ""}`}
              type="button"
              onClick={() => setActive("All")}
            >
              All
            </button>
            {specialties.map((specialty) => (
              <button
                key={specialty}
                className={`outline-button justify-start rounded-md ${active === specialty ? "bg-[#eef2ff]" : ""}`}
                type="button"
                onClick={() => setActive(specialty)}
              >
                {specialty}
              </button>
            ))}
          </aside>

          <div className="doctor-grid">
            {filteredDoctors.map((doctor) => (
              <DoctorCard key={doctor.slug} doctor={doctor} />
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
