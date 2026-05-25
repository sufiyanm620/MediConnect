import Image from "next/image";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";

const values = [
  {
    title: "Efficiency",
    copy: "Streamlined appointment scheduling that fits into your busy lifestyle.",
  },
  {
    title: "Convenience",
    copy: "Access trusted healthcare professionals from one calm, easy interface.",
  },
  {
    title: "Personalization",
    copy: "Choose doctors by speciality, availability, and care needs.",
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
          <Image src="/imagegroup.avif" alt="MediNova AI care team" width={720} height={520} unoptimized />
          <div className="content-copy">
            <p>
              Welcome to MediNova AI, a modern healthcare platform for booking
              appointments, discovering trusted doctors, and managing care journeys
              with role-based dashboards.
            </p>
            <p>
              MediNova AI connects patients with experienced Indian doctors across
              multiple specialities. Our goal is to make booking, tracking, and
              managing appointments smooth for patients, doctors, and administrators.
            </p>
            <p>
              We combine a premium medical interface, AI-ready care workflows, and
              secure authentication so clinics can operate with confidence.
            </p>
          </div>
        </div>

        <div className="section-heading mt-20">
          <h2>Why Choose Us</h2>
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
