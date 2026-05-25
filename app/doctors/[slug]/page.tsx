"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import DoctorCard from "../../components/doctor-card";
import Footer from "../../components/Footer";
import Navbar from "../../components/navbar";
import { doctors } from "../../../lib/doctors";

const days = [
  ["WED", "4"],
  ["THU", "5"],
  ["FRI", "6"],
  ["SAT", "7"],
  ["SUN", "8"],
  ["MON", "9"],
  ["TUE", "10"],
];

const times = ["10:00 am", "10:30 am", "11:00 am", "11:30 am", "12:00 pm", "12:30 pm", "01:00 pm"];

export default function DoctorProfile() {
  const params = useParams<{ slug: string }>();
  const doctor = useMemo(
    () => doctors.find((entry) => entry.slug === params.slug),
    [params.slug]
  );
  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedTime, setSelectedTime] = useState(3);

  if (!doctor) {
    return (
      <main>
        <Navbar account />
        <section className="page-shell section-block">
          <h1 className="text-3xl font-bold">Doctor not found</h1>
          <Link href="/doctors" className="primary-button mt-6">
            Back to doctors
          </Link>
        </section>
      </main>
    );
  }

  const related = doctors
    .filter((entry) => entry.specialization === doctor.specialization && entry.slug !== doctor.slug)
    .slice(0, 5);

  return (
    <main>
      <Navbar account />

      <section className="page-shell profile-page">
        <div className="profile-layout">
          <div className="profile-photo-panel">
            <Image src={doctor.image} alt={doctor.name} width={420} height={520} priority />
          </div>

          <div className="profile-info-panel">
            <h1>
              {doctor.name} <span className="verified">✓</span>
            </h1>
            <p className="mb-5 text-xl text-[#555b66]">
              {doctor.degree} - {doctor.specialization} <span className="pill">{doctor.experience} Years</span>
            </p>
            <strong>About ⓘ</strong>
            <p className="profile-copy">{doctor.focus}</p>
            <p className="fee-line">Appointment fee: {doctor.fees}</p>
          </div>
        </div>

        <div className="booking-slots">
          <h2>Booking slots</h2>
          <div className="day-row">
            {days.map(([day, date], index) => (
              <button
                className={`day-pill ${selectedDay === index ? "active" : ""}`}
                key={day}
                type="button"
                onClick={() => setSelectedDay(index)}
              >
                <span>{day}</span>
                <span>{date}</span>
              </button>
            ))}
          </div>

          <div className="time-row">
            {times.map((time, index) => (
              <button
                className={`time-pill ${selectedTime === index ? "active" : ""}`}
                key={time}
                type="button"
                onClick={() => setSelectedTime(index)}
              >
                {time}
              </button>
            ))}
          </div>

          <Link href={`/doctors/${doctor.slug}/book`} className="primary-button">
            Book an appointment
          </Link>
        </div>
      </section>

      <section className="section-block">
        <div className="page-shell">
          <div className="section-heading">
            <h2>Related Doctors</h2>
            <p>More MediNova AI doctors with similar care expertise.</p>
          </div>
          <div className="doctor-grid">
            {(related.length ? related : doctors.slice(0, 5)).map((entry) => (
              <DoctorCard key={entry.slug} doctor={entry} />
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
