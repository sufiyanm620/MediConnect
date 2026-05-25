"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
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
  appointmentDate?: string;
  appointmentTime?: string;
  symptoms: string;
  status: string;
}

export default function MyAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/appointments")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAppointments(data);
        } else {
          setStatus(data.error || "Unable to load appointments.");
        }
      })
      .catch(() => setStatus("Unable to load appointments."))
      .finally(() => setLoading(false));
  }, []);

  const cancelAppointment = async (id: string) => {
    const toastId = toast.loading("Cancelling appointment...");
    const res = await fetch("/api/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "cancelled" }),
    });

    if (!res.ok) {
      const data = await res.json();
      setStatus(data.error || "Unable to cancel appointment.");
      toast.error(data.error || "Unable to cancel appointment.", { id: toastId });
      return;
    }

    setAppointments((items) =>
      items.map((item) => (item._id === id ? { ...item, status: "cancelled" } : item))
    );
    toast.success("Appointment cancelled.", { id: toastId });
  };

  return (
    <main>
      <Navbar account />

      <section className="page-shell section-block">
        <h1 className="mb-6 text-2xl font-semibold text-[#565c66]">My appointments</h1>
        {status ? <p className="form-status error">{status}</p> : null}
        {loading ? <p className="form-status">Loading appointments...</p> : null}
        {!loading && appointments.length === 0 ? (
          <p className="form-status">No appointments booked yet.</p>
        ) : null}

        <div>
            {loading ? <p>Loading appointments...</p> : null}
            {!loading && appointments.length === 0 ? <p>No appointments found.</p> : null}
            {appointments.map((appointment) => {
              const doctor = doctors.find((entry) => entry.name === appointment.doctor) || doctors[0];
              const date = appointment.appointmentDate || appointment.date;
              const time = appointment.appointmentTime || appointment.time;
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
                      <strong>Date & Time:</strong> {date} | {time}
                    </p>
                  </div>
                  <div className="appointment-actions">
                    <button
                      className="payment-logo"
                      type="button"
                      onClick={() => toast.success("Payment flow coming soon.")}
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
