"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";
import { doctors } from "../../lib/doctors";

interface Appointment {
  _id: string;
  doctor: string;
  name: string;
  email: string;
  date: string;
  time: string;
  symptoms: string;
  status: string;
}

export default function MyAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const email = localStorage.getItem("userEmail");
    if (!email) {
      return;
    }

    fetch(`/api/appointments?email=${email}`)
      .then((res) => res.json())
      .then((data) => setAppointments(data));
  }, []);

  const cancelAppointment = async (id: string) => {
    await fetch("/api/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "cancelled" }),
    });
    setAppointments((items) =>
      items.map((item) => (item._id === id ? { ...item, status: "cancelled" } : item))
    );
  };

  const list =
    appointments.length > 0
      ? appointments
      : [
          {
            _id: "sample",
            doctor: "Dr. Ayushi Pandey",
            name: "Avinash Kr",
            email: "patient@example.com",
            date: "5 Oct 2024",
            time: "12:00 PM",
            symptoms: "",
            status: "pending",
          },
        ];

  return (
    <main>
      <Navbar account />
      {toast ? <div className="toast">{toast}</div> : null}

      <section className="page-shell section-block">
        <h1 className="mb-6 text-2xl font-semibold text-[#565c66]">My appointments</h1>

        <div>
            {list.map((appointment) => {
              const doctor = doctors.find((entry) => entry.name === appointment.doctor) || doctors[0];
              return (
                <article className="appointment-row" key={appointment._id}>
                  <Image src={doctor.image} alt={doctor.name} width={180} height={180} />
                  <div>
                    <h2 className="text-xl font-bold">{appointment.doctor}</h2>
                    <p className="text-[#6b7280]">{doctor.specialization}</p>
                    <p className="mt-3 font-bold">Address:</p>
                    <p className="text-[#6b7280]">{doctor.address[0]}</p>
                    <p className="text-[#6b7280]">{doctor.address[1]}</p>
                    <p className="mt-2">
                      <strong>Date & Time:</strong> {appointment.date} | {appointment.time}
                    </p>
                  </div>
                  <div className="appointment-actions">
                    <button
                      className="payment-logo"
                      type="button"
                      onClick={() => setToast("Appointment Booked")}
                    >
                      stripe
                    </button>
                    <button className="payment-logo" type="button">
                      Razorpay
                    </button>
                    {appointment.status === "cancelled" ? (
                      <span className="status-pill cancelled">Cancelled</span>
                    ) : (
                      <button
                        className="danger-button rounded-none"
                        type="button"
                        onClick={() => cancelAppointment(appointment._id)}
                      >
                        Cancel appointment
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
        </div>
      </section>

      <Footer />
    </main>
  );
}
