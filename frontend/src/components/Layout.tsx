import { NavLink, Outlet } from "react-router-dom";
import { useApp } from "../context";
import { roleLabel } from "../format";

const links = [
  { to: "/", label: "Dashboard", end: true, doctorOnly: true },
  { to: "/receptionist", label: "Receptionist" },
  { to: "/patients", label: "Patients" },
  { to: "/appointments", label: "Appointments" },
  { to: "/unavailable", label: "Doctor unavailable" },
  { to: "/invoices", label: "Billing" },
  { to: "/stock", label: "Stock" },
  { to: "/monitor", label: "Monitor receptionists", doctorOnly: true },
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
          <span>{user.full_name} · {roleLabel(user.role)}</span>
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
