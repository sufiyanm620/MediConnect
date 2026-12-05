"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import DoctorCard from "./components/doctor-card";
import Footer from "./components/Footer";
import Navbar from "./components/navbar";
import { specialties, type Doctor } from "../lib/doctors";

const specialtyInitials = ["+", "M", "D", "P", "N", "G"];

export default function HomePage() {
  const [topDoctors, setTopDoctors] = useState<Doctor[]>([]);

  useEffect(() => {
    fetch("/api/doctors?limit=10")
      .then((res) => res.json())
      .then((data) => setTopDoctors(Array.isArray(data) ? data : []))
      .catch(() => setTopDoctors([]));
  }, []);

  return (
    <main>
      <Navbar />

      <section className="page-shell">
        <div className="hero-card">
          <div className="hero-content">
            <h1>
              Doctor directory
              <br />
              and appointment requests
            </h1>
            <div className="hero-support">
              <div className="avatar-stack" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <p>
                Browse doctor profiles by specialty and request appointments.
              </p>
            </div>
            <Link href="/doctors" className="primary-button hero-button">
              Explore doctors →
            </Link>
          </div>
          <div className="hero-image-wrap">
            <Image
              src="/imagegroup.avif"
              alt="Illustrative photo of healthcare workers"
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
              Browse the doctor directory.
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

      <section className="section-block">
        <div className="page-shell">
          <div className="section-heading">
            <h2>Recent directory listings</h2>
            <p>Browse profiles across the specialties in the directory.</p>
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
            <span className="eyebrow">Patient workspace</span>
            <h2>Manage your appointment requests</h2>
          </div>
          <Link href="/login" className="primary-button">
            Sign in
          </Link>
        </div>
      </section>

      <section className="page-shell">
        <div className="cta-banner">
          <div>
            <h2>
              Create an account to request appointments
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
