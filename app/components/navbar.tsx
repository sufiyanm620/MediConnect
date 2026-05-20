"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

type NavbarProps = {
  account?: boolean;
};

const links = [
  { href: "/", label: "Home" },
  { href: "/doctors", label: "All Doctors" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function Logo() {
  return (
    <Link href="/" className="brand" aria-label="PrimeMed home">
      <span className="brand-icon" />
      <span>PrimeMed</span>
    </Link>
  );
}

export default function Navbar({ account = false }: NavbarProps) {
  const pathname = usePathname();

  const logout = () => {
    localStorage.removeItem("userEmail");
    window.location.href = "/login";
  };

  return (
    <header className="site-header">
      <div className="page-shell site-nav">
        <Logo />

        <nav className="nav-links" aria-label="Main navigation">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={pathname === link.href ? "active" : ""}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {account ? (
          <div className="profile-menu">
            <button className="profile-trigger" type="button" aria-label="Open profile menu">
              <span className="profile-avatar">
                <Image src="/image10.png" alt="" width={38} height={38} />
              </span>
              <span>⌄</span>
            </button>
            <div className="profile-menu-panel">
              <Link href="/doctors/profile">My Profile</Link>
              <Link href="/my-appointments">My Appointments</Link>
              <button type="button" onClick={logout}>
                Logout
              </button>
            </div>
          </div>
        ) : (
          <Link href="/login" className="primary-button compact-button">
            Create account
          </Link>
        )}
      </div>
    </header>
  );
}
