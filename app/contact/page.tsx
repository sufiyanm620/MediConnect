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
          <Image src="/doctor.png" alt="PrimeMed support doctor" width={620} height={520} />
          <div className="content-copy">
            <div>
              <h3 className="text-xl font-bold text-[#111827]">Our Office</h3>
              <p>54709 Willms Station, Suite 350, Washington, USA</p>
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#111827]">Contact</h3>
              <p>Tel: +1-212-456-7890</p>
              <p>Email: greatstackdev@gmail.com</p>
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#111827]">Careers at PrimeMed</h3>
              <p>Learn more about our teams and current openings.</p>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}
