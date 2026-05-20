"use client";

import Image from "next/image";
import Link from "next/link";
import DoctorCard from "./components/doctor-card";
import Footer from "./components/Footer";
import Navbar from "./components/navbar";
import { doctors, specialties } from "../lib/doctors";

const specialtyInitials = ["+", "M", "D", "P", "N", "G"];

export default function HomePage() {
  return (
    <main>
      <Navbar account />

      <section className="page-shell">
        <div className="hero-card">
          <div className="hero-content">
            <h1>
              Book Appointment
              <br />
              With Trusted Doctors
            </h1>
            <div className="hero-support">
              <div className="avatar-stack" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <p>
                Meet verified doctors, compare specialities, and reserve visits
                <br />
                hassle-free.
              </p>
            </div>
            <Link href="/doctors" className="primary-button hero-button">
              Book appointment →
            </Link>
          </div>
          <div className="hero-image-wrap">
            <Image
              src="/imagegroup.avif"
              alt="PrimeMed care team"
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
              Simply browse through our extensive list of trusted doctors,
              schedule your appointment hassle-free.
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
            <h2>Top Doctors to Book</h2>
            <p>Simply browse through our extensive list of trusted doctors.</p>
          </div>

          <div className="doctor-grid">
            {doctors.slice(0, 10).map((doctor) => (
              <DoctorCard key={doctor.slug} doctor={doctor} />
            ))}
          </div>

          <div className="more-button-row">
            <Link href="/doctors" className="secondary-button">
              more
            </Link>
          </div>
        </div>
      </section>

      <section className="page-shell">
        <div className="cta-banner">
          <div>
            <h2>
              Start your care plan
              <br />
              with 100+ trusted doctors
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
