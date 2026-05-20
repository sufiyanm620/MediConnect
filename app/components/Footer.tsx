import { Logo } from "./navbar";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="page-shell">
        <div className="footer-grid">
          <div>
            <Logo />
            <p>
              PrimeMed helps patients discover verified doctors, compare care
              options, and book visits with a calm, modern experience.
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
        <p className="footer-copy">Copyright 2024 @ PrimeMed Health - All Right Reserved.</p>
      </div>
    </footer>
  );
}
