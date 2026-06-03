"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, PlusCircle, Stethoscope, UserCircle, Users } from "lucide-react";
import { Logo } from "./navbar";

const doctorMenu = [
  { name: "Dashboard", path: "/doctor/dashboard", icon: LayoutDashboard },
  { name: "Appointments", path: "/doctor/appointments", icon: CalendarDays },
  { name: "Profile", path: "/doctor/profile", icon: UserCircle },
];

const adminMenu = [
  { name: "Dashboard", path: "/admin/dashboard", icon: LayoutDashboard },
  { name: "Appointments", path: "/admin/appointments", icon: CalendarDays },
  { name: "Add Doctor", path: "/admin/add-doctor", icon: PlusCircle },
  { name: "Doctors", path: "/admin/doctors", icon: Stethoscope },
  { name: "Patients", path: "/admin/patients", icon: Users },
];

export function DashboardTopbar({ role = "Doctor" }) {
  const logout = async () => {
    if (role === "Admin") {
      await fetch("/api/admin/login", { method: "DELETE" }).catch(() => null);
      localStorage.removeItem("adminToken");
      window.location.href = "/admin/login";
      return;
    }

    await fetch("/api/doctors/login", { method: "DELETE" }).catch(() => null);
    localStorage.removeItem("doctorToken");
    localStorage.removeItem("doctorEmail");
    window.location.href = "/doctor/login";
  };

  return (
    <div className="dashboard-topbar">
      <div className="dashboard-brand">
        <Logo />
        <span className="role-badge">{role}</span>
      </div>
      <button className="primary-button compact-button" type="button" onClick={logout}>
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
          <Link key={item.path} href={item.path} className={pathname === item.path ? "active" : ""}>
            <span className="nav-icon"><item.icon size={18} /></span>
            <span>{item.name}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}
