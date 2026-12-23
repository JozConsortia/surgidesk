import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../api";
import { ErrorBox, Loading, Section } from "../components/Fields";
import Staff from "../components/Staff";
import { useApp } from "../context";
import { fmtDateTime, fmtMoney, fmtTime, label, shiftDate, todayISO } from "../format";
import type { AuditEntry, StaffActivity } from "../types";

const REFRESH_MS = 30_000;

const ACTIONS: Record<string, string> = {
  "login session": "Signed in",
  "login_failed session": "Failed sign-in",
  "create patient": "Registered patient",
  "update patient": "Updated patient details",
  "create appointment": "Booked appointment",
  "update appointment": "Updated appointment",
  "check_in appointment": "Checked in patient",
  "create invoice": "Created invoice",
  "update invoice": "Updated invoice",
  "delete invoice": "Deleted draft invoice",
  "create payment": "Recorded payment",
  "create unavailable time": "Blocked the doctor's time",
  "delete unavailable time": "Removed a block on the doctor's time",
  "create stock item": "Added stock item",
  "update stock item": "Changed stock item",
  "received stock": "Received stock",
  "used stock": "Used stock",
  "written_off stock": "Wrote off stock",
  "create stock take": "Did a stock take",
  "update password": "Changed own password",
};

const PAGES: Record<string, string> = { patient: "/patients", appointment: "/appointments", invoice: "/invoices" };

const describe = (e: AuditEntry) => ACTIONS[`${e.action} ${e.entity}`] ?? `${label(e.action)} ${e.entity}`;

/** The doctor's view of what reception is doing. */
export default function Receptionists() {
  const { settings } = useApp();
  const [date, setDate] = useState(todayISO());
  const [person, setPerson] = useState("");
  const { data, error, reload } = useApi<StaffActivity>(`/staff/activity?date=${date}`);
  const today = todayISO();
  const yesterday = shiftDate(today, -1);
  const money = (n: number) => fmtMoney(n, settings.currency);

  useEffect(() => {
    const t = setInterval(reload, REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  const day = data?.date === date ? data : null;
  const entries = (day?.entries ?? []).filter((e) => !person || e.username === person);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Monitor receptionists</h1>
          <p className="muted">What happened at reception. Updates every 30 seconds.</p>
        </div>
      </header>
      <div className="toolbar">
        <button className={`btn ${date === today ? "primary" : ""}`} onClick={() => setDate(today)}>Today</button>
        <button className={`btn ${date === yesterday ? "primary" : ""}`} onClick={() => setDate(yesterday)}>Yesterday</button>
        <label>Date <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      </div>
      <ErrorBox error={error} />
      {!day ? (
        !error && <Loading />
      ) : (
        <>
          <Section title="Summary for the day">
            {day.people.length === 0 ? (
              <p className="muted">No receptionists yet. Add one below.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Receptionist</th><th>Last sign-in</th><th className="right">Registered</th><th className="right">Booked</th>
                      <th className="right">Checked in</th><th className="right">Invoices</th><th className="right">Cash taken</th><th className="right">All payments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {day.people.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.full_name}</strong> {!p.active && <span className="muted small">(login disabled)</span>}
                          {p.failed_logins > 0 && <div className="alert-text small">Failed sign-ins: {p.failed_logins}</div>}
                        </td>
                        <td className="nowrap">{p.last_login ? fmtDateTime(p.last_login) : "None recorded"}</td>
                        <td className="right">{p.patients}</td>
                        <td className="right">{p.bookings}</td>
                        <td className="right">{p.check_ins}</td>
                        <td className="right">{p.invoices}</td>
                        <td className="right nowrap">{money(p.cash)}</td>
                        <td className="right nowrap"><strong>{money(p.received)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section
            title="Everything they did"
            actions={
              day.people.length > 1 && (
                <select className="inline-select" aria-label="Show activity for" value={person} onChange={(e) => setPerson(e.target.value)}>
                  <option value="">All receptionists</option>
                  {day.people.map((p) => <option key={p.id} value={p.username}>{p.full_name}</option>)}
                </select>
              )
            }
          >
            {entries.length === 0 ? (
              <p className="muted">Nothing recorded on this day.</p>
            ) : (
              <table>
                <thead><tr><th>Time</th><th>Receptionist</th><th>Action</th><th>Details</th><th /></tr></thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className="nowrap">{fmtTime(e.timestamp)}</td>
                      <td>{e.full_name}</td>
                      <td className={e.action === "login_failed" ? "alert-text" : ""}>{describe(e)}</td>
                      <td className="muted">{e.summary}</td>
                      <td className="right">
                        {PAGES[e.entity] && e.entity_id && e.action !== "delete" && <Link to={`${PAGES[e.entity]}/${e.entity_id}`}>Open</Link>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </>
      )}
      <Staff onChange={reload} />
    </>
  );
}
