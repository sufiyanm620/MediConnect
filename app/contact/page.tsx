import Image from "next/image";
import Footer from "../components/Footer";
import Navbar from "../components/navbar";

export default function ContactPage() {
  return (
    <main>
      <Navbar />
      <section className="page-shell section-block">
        <div className="section-heading">
          <h2>Contact Us</h2>
        </div>
        <div className="contact-hero">
          <Image src="/doctor.png" alt="MediNova AI support doctor" width={620} height={520} />
          <div className="content-copy">
            <div>
              <h3 className="text-xl font-bold text-[#111827]">Our Office</h3>
              <p>MediNova AI Care Hub, Bengaluru, Karnataka, India</p>
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#111827]">Contact</h3>
              <p>Tel: +91-98765-43210</p>
              <p>Email: care@medinova.ai</p>
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#111827]">Careers at MediNova AI</h3>
              <p>Learn more about our teams and current openings.</p>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}
