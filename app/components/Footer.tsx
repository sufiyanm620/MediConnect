import { Logo } from "./navbar";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="page-shell">
        <div className="footer-grid">
          <div>
            <Logo />
            <p>
              MediNova AI brings intelligent doctor discovery, appointment
              booking, and role-based healthcare dashboards into one premium
              platform.
            </p>
          </div>
          <div>
            <h3>Company</h3>
            <p>Home</p>
            <p>About us</p>
            <p>Delivery</p>
            <p>Privacy policy</p>
          </div>
          <div>
            <h3>Get in touch</h3>
            <p>+1-212-456-7890</p>
            <p>greatstackdev@gmail.com</p>
          </div>
        </div>
        <p className="footer-copy">Copyright 2026 @ MediNova AI Health - All Right Reserved.</p>
      </div>
    </footer>
  );
}
