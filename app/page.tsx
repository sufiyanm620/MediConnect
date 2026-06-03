"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import DoctorCard from "./components/doctor-card";
import Footer from "./components/Footer";
import Navbar from "./components/navbar";
import { specialties, type Doctor } from "../lib/doctors";

const specialtyInitials = ["+", "M", "D", "P", "N", "G"];

const stats = [
  ["10k+", "appointments coordinated"],
  ["96%", "patient satisfaction"],
  ["24/7", "AI care guidance"],
  ["35+", "clinic workflows supported"],
];

const testimonials = [
  {
    quote: "Booking a specialist felt premium and clear. I could compare doctors and confirm my slot in minutes.",
    name: "Aisha Khan",
  },
  {
    quote: "The doctor dashboard gives me appointment status, patient count, and booking actions in one focused view.",
    name: "Dr. Sameer Kulkarni",
  },
  {
    quote: "The admin panel makes it simple to manage doctors, patients, and appointments without switching systems.",
    name: "Nikita Rao",
  },
];

export default function HomePage() {
  const [topDoctors, setTopDoctors] = useState<Doctor[]>([]);

  useEffect(() => {
    fetch("/api/doctors")
      .then((res) => res.json())
      .then((data) => setTopDoctors(Array.isArray(data) ? data.slice(0, 10) : []))
      .catch(() => setTopDoctors([]));
  }, []);

  return (
    <main>
      <Navbar account />

      <section className="page-shell">
        <div className="hero-card">
          <div className="hero-content">
            <h1>
              AI-powered care
              <br />
              for modern clinics
            </h1>
            <div className="hero-support">
              <div className="avatar-stack" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <p>
                Discover verified Indian doctors, compare specialities, and reserve visits
                <br />
                through a secure role-based healthcare platform.
              </p>
            </div>
            <Link href="/doctors" className="primary-button hero-button">
              Explore doctors →
            </Link>
          </div>
          <div className="hero-image-wrap">
            <Image
              src="/imagegroup.avif"
              alt="MediNova AI care team"
              width={900}
              height={620}
              priority
              unoptimized
            />
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="page-shell">
          <div className="section-heading">
            <h2>Find by Speciality</h2>
            <p>
              Search by care type, review availability, and move from discovery
              to booking with fewer steps.
            </p>
          </div>

          <div className="specialty-row">
            {specialties.map((specialty, index) => (
              <Link href="/doctors" className="specialty-card" key={specialty}>
                <span className="specialty-icon">{specialtyInitials[index]}</span>
                <span>{specialty}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="page-shell">
        <div className="stats-grid">
          {stats.map(([value, label]) => (
            <article className="stat-card" key={label}>
              <strong>{value}</strong>
              <span>{label}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="section-block">
        <div className="page-shell">
          <div className="section-heading">
            <h2>Top Doctors to Book</h2>
            <p>Curated doctors across general care, dermatology, neurology, pediatrics, and more.</p>
          </div>

          <div className="doctor-grid">
            {topDoctors.map((doctor) => (
              <DoctorCard key={doctor.slug} doctor={doctor} />
            ))}
            {topDoctors.length === 0 ? <p className="form-status">No doctors available yet.</p> : null}
          </div>

          <div className="more-button-row">
            <Link href="/doctors" className="secondary-button">
              more
            </Link>
          </div>
        </div>
      </section>

      <section className="page-shell">
        <div className="ai-banner">
          <div>
            <span className="eyebrow">MediNova AI assistant</span>
            <h2>Turn symptoms, history, and booking needs into smarter care journeys.</h2>
            <p>
              The platform is ready for an AI assistant layer that can guide patients,
              summarize health notes, and help clinics prioritize follow-ups.
            </p>
          </div>
          <Link href="/login" className="primary-button">
            Start secure access
          </Link>
        </div>
      </section>

      <section className="section-block">
        <div className="page-shell">
          <div className="section-heading">
            <h2>Trusted by care teams</h2>
            <p>Role-based workflows for patients, doctors, and administrators.</p>
          </div>
          <div className="testimonial-grid">
            {testimonials.map((item) => (
              <article className="testimonial-card" key={item.name}>
                <p>“{item.quote}”</p>
                <strong>{item.name}</strong>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="page-shell">
        <div className="cta-banner">
          <div>
            <h2>
              Build your care network
              <br />
              with trusted specialists
            </h2>
            <Link href="/signup" className="primary-button hero-button mt-7">
              Create account
            </Link>
          </div>
          <Image src="/image12.png" alt="Smiling doctor" width={900} height={600} />
        </div>
      </section>

      <Footer />
    </main>
  );
}
