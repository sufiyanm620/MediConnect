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
          <Image src="/imagegroup.avif" alt="PrimeMed care team" width={720} height={520} unoptimized />
          <div className="content-copy">
            <p>
              Welcome to PrimeMed, your trusted partner in managing healthcare
              appointments simply and confidently.
            </p>
            <p>
              PrimeMed connects patients with experienced doctors across multiple
              specialities. Our goal is to make booking, tracking, and managing
              appointments smooth for patients, doctors, and administrators.
            </p>
            <p>
              We are committed to improving access to healthcare through a clean
              digital experience, transparent doctor details, and reliable booking
              flows.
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
