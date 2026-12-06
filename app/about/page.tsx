import Image from "next/image";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";

const values = [
  {
    title: "Appointments",
    copy: "Request a visit and view its status.",
  },
  {
    title: "Directory",
    copy: "Browse listed profiles by specialty.",
  },
  {
    title: "Workspaces",
    copy: "Patients, doctors, and administrators have separate workspaces.",
  },
];

export default function AboutPage() {
  return (
    <main>
      <Navbar />
      <section className="page-shell section-block">
        <div className="section-heading">
          <h2>About Us</h2>
        </div>
        <div className="about-hero">
          <Image src="/imagegroup.avif" alt="Illustrative photo of healthcare workers" width={720} height={520} unoptimized />
          <div className="content-copy">
            <p>
              MediNova AI is the name of this MediConnect portfolio demo. It
              demonstrates a doctor directory and appointment requests.
            </p>
            <p>
              Clinic-admin listing approval does not confirm a medical licence
              or professional qualifications.
            </p>
            <p>
              Demo only. Do not enter real patient information. This site does
              not provide medical advice or emergency services.
            </p>
          </div>
        </div>

        <div className="section-heading mt-20">
          <h2>Demo Workspaces</h2>
        </div>
        <div className="value-grid">
          {values.map((value) => (
            <article className="value-card" key={value.title}>
              <h3>{value.title}</h3>
              <p>{value.copy}</p>
            </article>
          ))}
        </div>
      </section>
      <Footer />
    </main>
  );
}
