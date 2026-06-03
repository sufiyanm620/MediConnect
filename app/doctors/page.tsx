"use client";

import { useEffect, useMemo, useState } from "react";
import DoctorCard from "../components/doctor-card";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";
import { specialties, type Doctor } from "../../lib/doctors";

type DoctorSearchItem = Doctor & {
  _id?: string;
  about?: string;
  focus?: string;
  city?: string;
  source?: string;
};

function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .replace(/\bdr\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export default function DoctorsPage() {
  const [allDoctors, setAllDoctors] = useState<DoctorSearchItem[]>([]);
  const [active, setActive] = useState("All");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recommended");

  useEffect(() => {
    fetch("/api/doctors")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAllDoctors(data);
        }
      })
      .catch(() => setAllDoctors([]));
  }, []);

  const specialtyOptions = useMemo(
    () => ["All", ...Array.from(new Set([...specialties, ...allDoctors.map((doctor) => doctor.specialization)]))],
    [allDoctors]
  );
  const normalizedQuery = normalizeSearch(query);
  const filteredDoctors = [...allDoctors]
    .filter((doctor) => active === "All" || doctor.specialization === active)
    .filter((doctor) => {
      if (!normalizedQuery) return true;

      return normalizeSearch([
        doctor.name,
        doctor.specialization,
        doctor.location,
        doctor.city,
        doctor.about,
        doctor.focus,
      ].join(" ")).includes(normalizedQuery);
    })
    .sort((a, b) => {
      if (sort === "fees") {
        return Number(a.fees.replace(/\D/g, "")) - Number(b.fees.replace(/\D/g, ""));
      }

      if (sort === "experience") {
        return b.experience - a.experience;
      }

      return 0;
    });

  return (
    <main>
      <Navbar account />

      <section className="page-shell section-block">
        <p className="mb-6 text-[#4f5560]">
          Browse through the doctors specialist.
        </p>

        <div className="glass-card mb-6 grid gap-4 p-4 md:grid-cols-[1fr_220px]">
          <label className="auth-field">
            <span>Search doctors</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, city, or specialization"
            />
          </label>
          <label className="auth-field">
            <span>Sort by</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="recommended">Recommended</option>
              <option value="fees">Fees: low to high</option>
              <option value="experience">Experience</option>
            </select>
          </label>
        </div>

        <div className="grid gap-8 lg:grid-cols-[230px_1fr]">
          <aside className="grid content-start gap-3">
            <button
              className={`outline-button justify-start rounded-md ${active === "All" ? "bg-[#eef2ff]" : ""}`}
              type="button"
              onClick={() => setActive("All")}
            >
              All
            </button>
            {specialtyOptions.filter((specialty) => specialty !== "All").map((specialty) => (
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
            {filteredDoctors.length === 0 ? <p className="form-status">No doctors match your filters.</p> : null}
            {filteredDoctors.map((doctor) => (
              <DoctorCard
                key={doctor._id || doctor.slug}
                doctor={{ ...doctor, source: doctor.source || "featured" }}
              />
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
