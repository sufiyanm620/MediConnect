"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./navbar";

const doctorMenu = [
  { name: "Dashboard", path: "/doctors/dashboard", icon: "D" },
  { name: "Appointments", path: "/doctors/appointments", icon: "A" },
  { name: "Profile", path: "/doctors/profile", icon: "P" },
];

const adminMenu = [
  { name: "Dashboard", path: "/admin/dashboard", icon: "D" },
  { name: "Appointments", path: "/admin/appointments", icon: "A" },
  { name: "Add Doctor", path: "/admin/add-doctor", icon: "+" },
  { name: "Doctors List", path: "/admin/doctor-list", icon: "L" },
];

export function DashboardTopbar({ role = "Doctor" }) {
  return (
    <div className="dashboard-topbar">
      <div className="dashboard-brand">
        <Logo />
        <span className="role-badge">{role}</span>
      </div>
      <button className="primary-button compact-button" type="button">
        Logout
      </button>
    </div>
  );
}

export default function Sidebar({ role = "doctor" }) {
  const pathname = usePathname();
  const menu = role === "admin" ? adminMenu : doctorMenu;

  return (
    <aside className="dashboard-sidebar">
      <nav className="dashboard-nav" aria-label={`${role} dashboard`}>
        {menu.map((item) => (
          <Link
            key={item.path}
            href={item.path}
            className={pathname === item.path ? "active" : ""}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.name}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}
