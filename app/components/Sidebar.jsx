"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, PlusCircle, Stethoscope, UserCircle, Users } from "lucide-react";
import { Logo } from "./navbar";
import toast from "react-hot-toast";
import { logoutRole } from "@/lib/browser-session";
import { useVerifiedRole } from "./session";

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
  const session = useVerifiedRole(role === "Admin" ? "admin" : "doctor");
  const logout = async () => {
    if (!session) return;
    await logoutRole(session).catch(() => toast.error("Unable to sign out. Please try again."));
  };

  return (
    <div className="dashboard-topbar">
      <div className="dashboard-brand">
        <Logo />
        <span className="role-badge">{role}</span>
      </div>
      <button className="primary-button compact-button" type="button" onClick={logout} disabled={!session}>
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
