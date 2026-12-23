import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, useApi } from "../api";
import AwayBanner from "../components/AwayBanner";
import { Badge, ErrorBox, Loading, Section } from "../components/Fields";
import WhatsApp from "../components/WhatsApp";
import { useApp } from "../context";
import { fmtMoney, fmtTime, label, shiftDate, todayISO } from "../format";
import type { DeskAppointment, FrontDeskDay } from "../types";
import { REMINDER_MESSAGE, fillMessage } from "../whatsapp";

const REFRESH_MS = 30_000;

const minutesSince = (value: string) => Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));

export default function Reception() {
  const { settings } = useApp();
  const [date, setDate] = useState(todayISO());
  const { data, error, reload } = useApi<FrontDeskDay>(`/frontdesk?date=${date}`);
  const [actionError, setActionError] = useState<string | null>(null);
  const today = todayISO();
  const money = (n: number) => fmtMoney(n, settings.currency);

  // Pick up changes made in the doctor's room and keep waiting times current.
  useEffect(() => {
    const t = setInterval(reload, REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  const change = async (a: DeskAppointment, body: object) => {
    setActionError(null);
    try {
      await api(`/appointments/${a.id}/desk`, { method: "PATCH", body });
    } catch (e) {
      setActionError((e as Error).message);
    }
    reload();
  };

  const setCover = (a: DeskAppointment, cover_status: string) => {
    if (cover_status === "unchecked") return change(a, { cover_status, cover_reference: null });
    const question = cover_status === "verified" ? "Authorisation or reference number (optional)" : "What is the problem with the cover?";
    const reference = prompt(question, a.cover_reference ?? "");
    if (reference !== null) change(a, { cover_status, cover_reference: reference.trim() || null });
  };

  // Ignore the previous day's rows while a newly picked day loads.
  const day = data?.date === date ? data : null;
  const list = day?.appointments ?? [];
  const expected = list.filter((a) => a.status === "booked");
  const waiting = list.filter((a) => a.status === "arrived");
  const active = list.filter((a) => a.status !== "cancelled" && a.status !== "no_show");
  const coverToCheck = active.filter((a) => a.medical_aid_name && a.cover_status === "unchecked");

  const totals = new Map<string, number>();
  day?.payments.forEach((p) => totals.set(p.method, (totals.get(p.method) ?? 0) + p.amount));
  const received = [...totals.values()].reduce((sum, n) => sum + n, 0);

  return (
    <>
      <header className="page-head">
        <h1>Receptionist</h1>
        <div className="actions">
          <Link className="btn" to="/patients/new">+ New patient</Link>
          <Link className="btn" to="/invoices/new">+ Invoice</Link>
          <Link className="btn primary" to="/appointments/new">+ Appointment</Link>
        </div>
      </header>
      <div className="toolbar">
        <button className={`btn ${date === today ? "primary" : ""}`} onClick={() => setDate(today)}>Today</button>
        <button className={`btn ${date === shiftDate(today, 1) ? "primary" : ""}`} onClick={() => setDate(shiftDate(today, 1))}>Tomorrow</button>
        <label>Date <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      </div>
      <AwayBanner />
      <ErrorBox error={actionError ?? error} />
      {!day ? (
        !error && <Loading />
      ) : (
        <>
          <div className="stats">
            <div className="stat"><span>Still expected</span><strong>{expected.length}</strong></div>
            <div className={`stat ${waiting.length ? "warn" : ""}`}><span>In the waiting room</span><strong>{waiting.length}</strong></div>
            <div className="stat"><span>To confirm by phone</span><strong>{expected.filter((a) => !a.confirmed).length}</strong></div>
            <div className="stat"><span>Medical aids to check</span><strong>{coverToCheck.length}</strong></div>
          </div>

          <Section title="Appointments">
            {list.length === 0 ? (
              <p className="muted">No appointments on this day.</p>
            ) : (
              <div className="table-scroll">
                <table className="desk">
                  <thead><tr><th>Time</th><th>Patient</th><th>Phone</th><th>Medical aid</th><th className="right">Owes</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {list.map((a) => (
                      <tr key={a.id}>
                        <td className="nowrap"><Link to={`/appointments/${a.id}`}>{fmtTime(a.start_time)}</Link></td>
                        <td>
                          <Link to={`/patients/${a.patient_id}`}><strong>{a.patient_name}</strong></Link>
                          <div className="muted small">{a.file_number} · {a.location_name} · {label(a.appointment_type)} {a.reason && `· ${a.reason}`}</div>
                        </td>
                        <td className="nowrap">
                          {a.phone ? <a href={`tel:${a.phone.replace(/\s/g, "")}`}>{a.phone}</a> : "—"}
                          {a.status === "booked" && (
                            <label className="check small">
                              <input type="checkbox" checked={!!a.confirmed} onChange={(e) => change(a, { confirmed: e.target.checked })} />
                              Confirmed
                            </label>
                          )}
                          {a.status === "booked" && !a.confirmed && !a.doctor_away && a.phone && (
                            <WhatsApp patientId={a.patient_id} phone={a.phone} message={fillMessage(REMINDER_MESSAGE, a, settings.practice_name)} text="WhatsApp reminder" />
                          )}
                        </td>
                        <td>
                          {a.medical_aid_name ? (
                            <>
                              {a.medical_aid_name} <span className="muted small">{a.medical_aid_number}</span>
                              <div>
                                <select className="inline-select" aria-label={`Medical aid check for ${a.patient_name}`} value={a.cover_status} onChange={(e) => setCover(a, e.target.value)}>
                                  <option value="unchecked">Not checked</option>
                                  <option value="verified">Verified</option>
                                  <option value="problem">Problem</option>
                                </select>{" "}
                                {a.cover_status !== "unchecked" && <Badge value={a.cover_status} />}
                              </div>
                              {a.cover_reference && <div className="muted small">{a.cover_reference}</div>}
                            </>
                          ) : (
                            <span className="muted">Private</span>
                          )}
                        </td>
                        <td className="right nowrap">
                          {a.balance > 0 ? <Link className="alert-text" to={`/patients/${a.patient_id}?tab=invoices`}>{money(a.balance)}</Link> : "—"}
                        </td>
                        <td className="nowrap">
                          <Badge value={a.status} />
                          {!!a.doctor_away && (a.status === "booked" || a.status === "arrived") && <div className="alert-text small">Doctor unavailable</div>}
                          {a.status === "arrived" && a.arrived_at && date === today && <div className="waiting small">Waiting {minutesSince(a.arrived_at)} min</div>}
                        </td>
                        <td className="right nowrap">
                          {a.status === "booked" && date === today && <button className="btn small primary" onClick={() => change(a, { status: "arrived" })}>Check in</button>}{" "}
                          {a.status === "booked" && date <= today && <button className="btn small" onClick={() => change(a, { status: "no_show" })}>No-show</button>}
                          {a.status === "arrived" && <button className="btn small" onClick={() => change(a, { status: "completed" })}>Visit done</button>}
                          {a.status === "completed" && <Link className="btn small" to={`/invoices/new?patient_id=${a.patient_id}`}>+ Invoice</Link>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Cash-up: payments recorded on this day">
            {day.payments.length === 0 ? (
              <p className="muted">No payments recorded.</p>
            ) : (
              <>
                <div className="cashup">
                  {[...totals].map(([method, amount]) => <div key={method}><span>{label(method)}</span><strong>{money(amount)}</strong></div>)}
                  <div><span>Total</span><strong>{money(received)}</strong></div>
                </div>
                <table>
                  <thead><tr><th>Invoice</th><th>Patient</th><th>Method</th><th>Reference</th><th>Received by</th><th className="right">Amount</th></tr></thead>
                  <tbody>
                    {day.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="mono"><Link to={`/invoices/${p.invoice_id}`}>{p.invoice_number}</Link></td>
                        <td>{p.patient_name}</td>
                        <td>{label(p.method)}</td>
                        <td>{p.reference ?? "—"}</td>
                        <td>{p.received_by}</td>
                        <td className="right">{money(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </Section>
        </>
      )}
    </>
  );
}
