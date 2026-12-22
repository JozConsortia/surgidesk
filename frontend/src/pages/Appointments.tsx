import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, useApi } from "../api";
import { Badge, ErrorBox, Loading } from "../components/Fields";
import { fmtTime, label, todayISO } from "../format";
import type { Appointment } from "../types";

const STATUSES = ["booked", "arrived", "completed", "cancelled", "no_show"];

function shift(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export default function Appointments() {
  const navigate = useNavigate();
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(shift(todayISO(), 6));
  const { data, error, loading, reload } = useApi<Appointment[]>(`/appointments?date_from=${from}&date_to=${to}`);
  const [actionError, setActionError] = useState<string | null>(null);

  const setStatus = async (a: Appointment, status: string) => {
    try {
      await api(`/appointments/${a.id}`, { method: "PUT", body: { ...a, status } });
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  };

  const move = (days: number) => {
    setFrom(shift(from, days));
    setTo(shift(to, days));
  };

  // Group appointments by day
  const groups = new Map<string, Appointment[]>();
  data?.forEach((a) => {
    const day = a.start_time.slice(0, 10);
    groups.set(day, [...(groups.get(day) ?? []), a]);
  });

  return (
    <>
      <header className="page-head">
        <h1>Appointments</h1>
        <Link className="btn primary" to="/appointments/new">+ New appointment</Link>
      </header>
      <div className="toolbar">
        <button className="btn" onClick={() => move(-7)}>← Previous week</button>
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="btn" onClick={() => move(7)}>Next week →</button>
        <button className="btn" onClick={() => { setFrom(todayISO()); setTo(shift(todayISO(), 6)); }}>This week</button>
      </div>
      <ErrorBox error={error ?? actionError} />
      {loading && !data ? (
        <Loading />
      ) : groups.size === 0 ? (
        <div className="card"><p className="muted">No appointments in this period.</p></div>
      ) : (
        [...groups.entries()].map(([day, items]) => (
          <div className="card" key={day}>
            <h2 className="day-title">
              {new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
            </h2>
            <table className="hover">
              <tbody>
                {items.map((a) => (
                  <tr key={a.id}>
                    <td className="nowrap" onClick={() => navigate(`/appointments/${a.id}`)}>
                      {fmtTime(a.start_time)} <span className="muted small">({a.duration_minutes}m)</span>
                    </td>
                    <td onClick={() => navigate(`/appointments/${a.id}`)}>
                      <strong>{a.patient_name}</strong>
                      <div className="muted small">{label(a.appointment_type)} {a.reason && `· ${a.reason}`}</div>
                    </td>
                    <td><Badge value={a.status} /></td>
                    <td className="right">
                      <select className="inline-select" value={a.status} onChange={(e) => setStatus(a, e.target.value)}>
                        {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}
    </>
  );
}
