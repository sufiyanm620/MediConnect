"use client";

import { useEffect, useState } from "react";
import DoctorCard from "../components/doctor-card";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";
import { specialties, type Doctor } from "../../lib/doctors";
import { LoadError, PageControls, useListPage } from "../components/list-page";

type DoctorSearchItem = Doctor & {
  _id?: string;
  about?: string;
  focus?: string;
  city?: string;
  source?: string;
};

export default function DoctorsPage() {
  const [active, setActive] = useState("All");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recommended");
  const [term, setTerm] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);
  const params = new URLSearchParams({ sort, q: term, limit: "18", ...(active !== "All" && { specialty: active }) });
  const page = useListPage<DoctorSearchItem>(`/api/doctors?${params}`);
  const searching = term !== query.trim();
  const facets = useListPage<DoctorSearchItem>("/api/doctors?facets=1&limit=1");
  const specialtyOptions = [...new Set([...specialties, ...facets.specialties || []])];

  return (
    <main>
      <Navbar />

      <section className="page-shell section-block">
        <p className="mb-6 text-[#4f5560]">
          Browse through the doctors specialist.
        </p>

        <div className="glass-card mb-6 grid gap-4 p-4 md:grid-cols-[1fr_220px]">
          <label className="auth-field">
            <span>Search doctors</span>
            <input
              value={query}
              maxLength={100}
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
            {specialtyOptions.map((specialty) => (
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

          <div>
          <LoadError {...page} />
          <div className="doctor-grid">
            {page.loading || searching ? <p className="form-status" role="status">Loading doctors...</p> : null}
            {!searching && !page.loading && !page.error && page.items.length === 0 ? <p className="form-status">No doctors match your filters.</p> : null}
            {!searching && page.items.map((doctor) => (
              <DoctorCard
                key={doctor._id || doctor.slug}
                doctor={{ ...doctor, source: doctor.source || "featured" }}
              />
            ))}
          </div>
          <PageControls {...page} loading={page.loading || searching} />
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
