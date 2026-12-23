import { Link } from "react-router-dom";
import { useApi } from "../api";
import AwayBanner from "../components/AwayBanner";
import { Badge, ErrorBox, Loading, Section } from "../components/Fields";
import { useApp } from "../context";
import { fmtDateTime, fmtMoney, fmtTime, label } from "../format";
import type { Appointment, Dashboard as DashboardData } from "../types";

function AppointmentRows({ items, showDate }: { items: Appointment[]; showDate?: boolean }) {
  return (
    <table>
      <tbody>
        {items.map((a) => (
          <tr key={a.id}>
            <td className="nowrap">{showDate ? fmtDateTime(a.start_time) : fmtTime(a.start_time)}</td>
            <td>
              <Link to={`/patients/${a.patient_id}`}>{a.patient_name}</Link>
              <div className="muted small">{a.location_name} · {label(a.appointment_type)} {a.reason && `· ${a.reason}`}</div>
            </td>
            <td><Badge value={a.status} /></td>
            <td><Link to={`/appointments/${a.id}`}>Open</Link></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Dashboard() {
  const { user, settings } = useApp();
  const { data, error, loading } = useApi<DashboardData>("/dashboard");
  const today = new Date().toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Good day, {user.full_name}</h1>
          <p className="muted">{today}</p>
        </div>
        <div className="actions">
          <Link className="btn" to="/appointments/new">+ Appointment</Link>
          <Link className="btn" to="/invoices/new">+ Invoice</Link>
          <Link className="btn primary" to="/patients/new">+ New patient</Link>
        </div>
      </header>
      <AwayBanner />
      <ErrorBox error={error} />
      {loading || !data ? (
        <Loading />
      ) : (
        <>
          <div className="stats">
            <div className="stat"><span>Patients</span><strong>{data.total_patients}</strong></div>
            <div className="stat"><span>Today's appointments</span><strong>{data.todays_appointments.length}</strong></div>
            <div className="stat"><span>Invoiced this month</span><strong>{fmtMoney(data.invoiced_this_month, settings.currency)}</strong></div>
            <div className={`stat ${data.outstanding_amount > 0 ? "warn" : ""}`}>
              <span>Outstanding ({data.outstanding_invoices} invoices)</span>
              <strong>{fmtMoney(data.outstanding_amount, settings.currency)}</strong>
            </div>
          </div>

          <div className="grid-2">
            <Section title="Today's appointments" actions={<Link to="/appointments">View all</Link>}>
              {data.todays_appointments.length === 0 ? (
                <p className="muted">No appointments today.</p>
              ) : (
                <AppointmentRows items={data.todays_appointments} />
              )}
            </Section>

            <Section title="Coming up this week" actions={<Link to="/appointments">View all</Link>}>
              {data.upcoming_appointments.length === 0 ? (
                <p className="muted">Nothing booked for the next 7 days.</p>
              ) : (
                <AppointmentRows items={data.upcoming_appointments} showDate />
              )}
            </Section>
          </div>
        </>
      )}
    </>
  );
}
