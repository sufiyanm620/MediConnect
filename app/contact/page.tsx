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
          <Image src="/doctor.png" alt="" width={620} height={520} />
          <div className="content-copy">
            <div>
              <p>No support contact is listed for this portfolio demo.</p>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}
