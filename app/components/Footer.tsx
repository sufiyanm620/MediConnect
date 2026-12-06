import Link from "next/link";
import { Logo } from "./navbar";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="page-shell">
        <div className="footer-grid">
          <div>
            <Logo />
            <p>
              Doctor directory and appointment requests.
            </p>
          </div>
          <div>
            <h3>Company</h3>
            <p><Link href="/">Home</Link></p>
            <p><Link href="/about">About this demo</Link></p>
          </div>
          <div>
            <h3>Get in touch</h3>
            <p><Link href="/contact">Contact information</Link></p>
          </div>
        </div>
        <p className="footer-copy">Copyright 2026 @ MediNova AI Health - All Right Reserved.</p>
      </div>
    </footer>
  );
}
