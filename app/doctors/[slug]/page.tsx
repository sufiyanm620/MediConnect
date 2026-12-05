"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import DoctorCard from "../../components/doctor-card";
import Footer from "../../components/Footer";
import Navbar from "../../components/navbar";
import type { Doctor } from "../../../lib/doctors";
import { verificationLabel } from "../../../lib/doctor-state";

type Review = {
  name: string;
  rating: number;
  review?: string;
};

export default function DoctorProfile() {
  const params = useParams<{ slug: string }>();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [allDoctors, setAllDoctors] = useState<Doctor[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    fetch(`/api/doctors/${params.slug}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.error) {
          setDoctor(data);
        }
      })
      .catch(() => setDoctor(null));
  }, [params.slug]);

  useEffect(() => {
    fetch("/api/doctors")
      .then((res) => res.json())
      .then((data) => setAllDoctors(Array.isArray(data) ? data : []))
      .catch(() => setAllDoctors([]));
  }, []);

  useEffect(() => {
    if (!doctor?.name) return;

    fetch(`/api/appointments?reviewsDoctor=${encodeURIComponent(doctor.name)}`)
      .then((res) => res.json())
      .then((data) => setReviews(Array.isArray(data) ? data : []))
      .catch(() => setReviews([]));
  }, [doctor?.name]);

  if (!doctor) {
    return (
      <main>
        <Navbar />
        <section className="page-shell section-block">
          <h1 className="text-3xl font-bold">Doctor not found</h1>
          <Link href="/doctors" className="primary-button mt-6">
            Back to doctors
          </Link>
        </section>
      </main>
    );
  }

  const related = allDoctors
    .filter((entry) => entry.specialization === doctor.specialization && entry.slug !== doctor.slug)
    .slice(0, 5);
  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((total, item) => total + Number(item.rating || 0), 0) / reviews.length).toFixed(1)
      : doctor.rating;
  const initials = doctor.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <main>
      <Navbar />

      <section className="page-shell profile-page">
        <div className="profile-layout">
          <div className="profile-photo-panel">
            {doctor.image ? (
              <Image
                src={doctor.image}
                alt={doctor.name}
                width={420}
                height={520}
                priority
                unoptimized={Boolean(doctor.image.startsWith("http"))}
              />
            ) : (
              <div className="doctor-initials-avatar">{initials}</div>
            )}
          </div>

          <div className="profile-info-panel">
            <h1>{doctor.name}</h1>
            <p className="mb-5 text-xl text-[#555b66]">
              {doctor.degree} - {doctor.specialization} <span className="pill">{doctor.experience} Years</span>
            </p>
            <p className="mb-4 flex flex-wrap gap-2">
              <span className="pill">{verificationLabel(doctor.verification)}</span>
              <span className="pill">★ {averageRating} average rating</span>
            </p>
            <strong>About ⓘ</strong>
            <p className="profile-copy">{doctor.focus}</p>
            <p className="fee-line">Appointment fee: {doctor.fees}</p>
          </div>
        </div>

        <div className="booking-slots doctor-detail-actions">
          {doctor.canBook ? (
            <Link href={`/doctors/${doctor.slug || params.slug}/book`} className="primary-button">
              Book an appointment
            </Link>
          ) : <p className="form-status">Not available for booking.</p>}
          <Link href="/appointments" className="outline-button compact-button rounded-md">
            Write Review
          </Link>
        </div>

        <div className="booking-slots">
          <h2>Patient reviews</h2>
          <div className="booking-list">
            {reviews.length === 0 ? (
              <p className="form-status">No reviews yet. Reviews can be added from completed appointments.</p>
            ) : null}
            {reviews.map((review, index) => (
              <article className="booking-row" key={index}>
                <div>
                  <strong>{review.name}</strong>
                  <span>Rating: ★ {review.rating}</span>
                  <p className="profile-copy">{review.review || "No written review"}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="page-shell">
          <div className="section-heading">
            <h2>Related Doctors</h2>
            <p>More MediNova AI doctors with similar care expertise.</p>
          </div>
          <div className="doctor-grid">
            {related.map((entry) => (
              <DoctorCard key={entry.slug} doctor={entry} />
            ))}
            {related.length === 0 ? <p className="form-status">No related doctors yet.</p> : null}
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
