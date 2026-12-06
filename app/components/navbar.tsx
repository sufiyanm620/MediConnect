"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import toast from "react-hot-toast";
import { logoutRole } from "@/lib/browser-session";
import { getPageRole } from "@/lib/role-routing";
import { useVerifiedRole } from "./session";

const links = [
  { href: "/", label: "Home" },
  { href: "/doctors", label: "All Doctors" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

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

export function Logo() {
  return (
    <Link href="/" className="brand" aria-label="MediNova AI home">
      <span className="brand-icon" />
      <span>MediNova AI</span>
    </Link>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const currentRole = useVerifiedRole(getPageRole(pathname));
  const hasSession = Boolean(currentRole);
  const menuItems = currentRole ? roleMenu[currentRole] : [];

  const logout = async () => {
    if (!currentRole) return;
    await logoutRole(currentRole).catch(() => toast.error("Unable to sign out. Please try again."));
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
