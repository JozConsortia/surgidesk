import { NavLink, Outlet } from "react-router-dom";
import { useApp } from "../context";

const links = [
  { to: "/", label: "Dashboard", end: true, doctorOnly: true },
  { to: "/front-desk", label: "Front desk" },
  { to: "/patients", label: "Patients" },
  { to: "/appointments", label: "Appointments" },
  { to: "/invoices", label: "Billing" },
  { to: "/settings", label: "Settings" },
];

export default function Layout() {
  const { user, settings, logout } = useApp();
  return (
    <div className="shell">
      <aside className="sidebar no-print">
        <div className="brand">
          <div className="logo">✚</div>
          <div>
            <strong>SurgiDesk</strong>
            <small>{settings.practice_name}</small>
          </div>
        </div>
        <nav>
          {links.filter((l) => !l.doctorOnly || user.role === "doctor").map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span>{user.full_name}{user.role === "assistant" && " · Front desk"}</span>
          <button className="link" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
