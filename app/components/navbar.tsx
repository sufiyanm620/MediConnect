"use client";

import { useSyncExternalStore } from "react";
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

type SessionRole = "patient" | "doctor" | "admin" | null;

const roleMenu = {
  patient: [
    { href: "/profile", label: "Profile" },
    { href: "/appointments", label: "My Appointments" },
  ],
  doctor: [
    { href: "/doctor/dashboard", label: "Dashboard" },
    { href: "/doctor/appointments", label: "Appointments" },
    { href: "/doctor/profile", label: "Profile" },
  ],
  admin: [
    { href: "/admin/dashboard", label: "Dashboard" },
    { href: "/admin/doctors", label: "Manage Doctors" },
    { href: "/admin/appointments", label: "Appointments" },
  ],
};

function getStoredRole(): SessionRole {
  if (localStorage.getItem("adminToken")) return "admin";
  if (localStorage.getItem("doctorToken")) return "doctor";
  if (localStorage.getItem("userEmail")) return "patient";

  return null;
}

export function Logo() {
  return (
    <Link href="/" className="brand" aria-label="MediNova AI home">
      <span className="brand-icon" />
      <span>MediNova AI</span>
    </Link>
  );
}

export default function Navbar({ account = false }: NavbarProps) {
  const pathname = usePathname();
  const storedRole = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("storage", onStoreChange);
      return () => window.removeEventListener("storage", onStoreChange);
    },
    getStoredRole,
    () => null
  );
  const currentRole: SessionRole =
    storedRole ||
    (pathname.startsWith("/admin")
      ? "admin"
      : pathname.startsWith("/doctor") || pathname.startsWith("/doctors/dashboard") || pathname.startsWith("/doctors/appointments") || pathname.startsWith("/doctors/profile")
      ? "doctor"
      : account
      ? "patient"
      : null);
  const hasSession = Boolean(currentRole);
  const menuItems = currentRole ? roleMenu[currentRole] : [];

  const logout = async () => {
    await Promise.all([
      fetch("/api/users", { method: "DELETE" }).catch(() => null),
      fetch("/api/doctors/login", { method: "DELETE" }).catch(() => null),
      fetch("/api/admin/login", { method: "DELETE" }).catch(() => null),
    ]);

    localStorage.removeItem("userEmail");
    localStorage.removeItem("doctorToken");
    localStorage.removeItem("adminToken");
    localStorage.removeItem("doctorEmail");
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

        {hasSession ? (
          <div className="nav-actions">
            <div className="profile-menu notification-menu">
              <button className="notification-trigger" type="button" aria-label="Open notifications">
                <span className="notification-bell" aria-hidden="true">🔔</span>
                <span className="notification-dot">0</span>
              </button>
              <div className="profile-menu-panel notification-dropdown">
                <div className="notification-panel-item">
                  <strong>Notifications</strong>
                  <span>No notifications</span>
                </div>
              </div>
            </div>
            <div className="profile-menu">
              <button className="profile-trigger" type="button" aria-label="Open profile menu">
              <span className="notification-bell" aria-hidden="true">
                ME
              </span>
              <span>⌄</span>
              </button>
              <div className="profile-menu-panel">
                {menuItems.map((item) => (
                  <Link key={item.href} href={item.href}>
                    {item.label}
                  </Link>
                ))}
                <button type="button" onClick={logout}>
                  Logout
                </button>
              </div>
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
