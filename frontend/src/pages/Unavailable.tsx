import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, useApi } from "../api";
import { Checkbox, ErrorBox, Input, Loading, Section, TextArea } from "../components/Fields";
import WhatsApp from "../components/WhatsApp";
import { useApp } from "../context";
import { fmtDateTime, shiftDate, todayISO } from "../format";
import type { AffectedAppointment, Unavailability } from "../types";
import { useForm } from "../useForm";
import { UNAVAILABLE_MESSAGE, fillMessage, longDate } from "../whatsapp";

const REFRESH_MS = 30_000;
const NOTICE: Record<string, string> = { none: "Not told yet", notified: "Told", no_answer: "No answer" };

const blank = () => ({ from: shiftDate(todayISO(), 1), to: shiftDate(todayISO(), 1), whole: true, start: "08:00", end: "17:00", reason: "" });

function period(u: Unavailability): string {
  const midnight = (v: string) => v.slice(11, 16) === "00:00";
  if (!midnight(u.start_time) || !midnight(u.end_time)) return `${fmtDateTime(u.start_time)} to ${fmtDateTime(u.end_time)}`;
  const first = u.start_time.slice(0, 10);
  const last = shiftDate(u.end_time.slice(0, 10), -1);
  return first === last ? longDate(first) : `${longDate(first)} to ${longDate(last)}`;
}

export default function Unavailable() {
  const { settings } = useApp();
  const { data, error, reload } = useApi<Unavailability[]>("/unavailability");
  const { form, setForm, set } = useForm(blank());
  const [message, setMessage] = useState(UNAVAILABLE_MESSAGE);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(reload, REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  const send = async (path: string, method: string, body?: unknown) => {
    setActionError(null);
    try {
      await api(path, { method, body });
      reload();
      return true;
    } catch (e) {
      setActionError((e as Error).message);
      return false;
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const start_time = `${form.from}T${form.whole ? "00:00" : form.start}`;
    const end_time = form.whole ? `${shiftDate(form.to, 1)}T00:00` : `${form.to}T${form.end}`;
    if (await send("/unavailability", "POST", { start_time, end_time, reason: form.reason })) setForm(blank());
  };

  const remove = (u: Unavailability) => {
    if (confirm("Make the doctor available again at this time? Patients who were already told may need to hear that.")) send(`/unavailability/${u.id}`, "DELETE");
  };

  const desk = (a: AffectedAppointment, body: object) => send(`/appointments/${a.id}/desk`, "PATCH", body);
  const cancel = (a: AffectedAppointment) => {
    if (confirm(`Cancel ${a.patient_name}'s appointment?`)) desk(a, { status: "cancelled" });
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Doctor unavailable</h1>
          <p className="muted">Block time when the doctor is away, then tell the patients who are already booked.</p>
        </div>
      </header>
      <ErrorBox error={actionError ?? error} />

      <form onSubmit={add}>
        <Section title="Block time" actions={<button className="btn primary">Block this time</button>}>
          <div className="form-grid">
            <Input label="First day" type="date" value={form.from} onChange={(v) => setForm((f) => ({ ...f, from: v, to: f.to < v ? v : f.to }))} required />
            <Input label="Last day" type="date" value={form.to} onChange={set("to")} required />
            {!form.whole && <Input label="From" type="time" value={form.start} onChange={set("start")} required />}
            {!form.whole && <Input label="Until" type="time" value={form.end} onChange={set("end")} required />}
            <Input label="Reason (only staff see this)" value={form.reason} onChange={set("reason")} placeholder="e.g. Leave, conference" />
          </div>
          <Checkbox label="Whole day" checked={form.whole} onChange={set("whole")} />
        </Section>
      </form>

      {!data ? (
        !error && <Loading />
      ) : data.length === 0 ? (
        <div className="card"><p className="muted">No time is blocked from today onwards.</p></div>
      ) : (
        <>
          {data.map((u) => {
            const left = u.appointments.filter((a) => a.notice_status !== "notified").length;
            return (
              <Section key={u.id} title={period(u)} actions={<button className="btn small" onClick={() => remove(u)}>Remove block</button>}>
                <p className="muted">
                  {u.reason && `${u.reason} · `}
                  {u.appointments.length === 0
                    ? "No patients are booked in this time."
                    : `${u.appointments.length} still booked · ${left} left to tell`}
                </p>
                {u.appointments.length > 0 && (
                  <div className="table-scroll">
                    <table className="desk">
                      <thead><tr><th>Appointment</th><th>Patient</th><th>Phone</th><th>Contact</th><th>Result</th><th>Then</th></tr></thead>
                      <tbody>
                        {u.appointments.map((a) => (
                          <tr key={a.id}>
                            <td className="nowrap">{fmtDateTime(a.start_time)}<div className="muted small">{a.location_name}</div></td>
                            <td><Link to={`/patients/${a.patient_id}`}><strong>{a.patient_name}</strong></Link></td>
                            <td className="nowrap">{a.phone ? <a href={`tel:${a.phone.replace(/\s/g, "")}`}>{a.phone}</a> : "—"}</td>
                            <td className="nowrap"><WhatsApp patientId={a.patient_id} phone={a.phone} message={fillMessage(message, a, settings.practice_name)} /></td>
                            <td>
                              <select className="inline-select" aria-label={`Result for ${a.patient_name}`} value={a.notice_status} onChange={(e) => desk(a, { notice_status: e.target.value })}>
                                {Object.entries(NOTICE).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                              </select>
                            </td>
                            <td className="nowrap">
                              <Link className="btn small" to={`/appointments/${a.id}`}>Rebook</Link>{" "}
                              <button className="btn small danger-outline" onClick={() => cancel(a)}>Cancel</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>
            );
          })}
          <Section title="WhatsApp message">
            <TextArea label="You can change the wording. The words in { } are filled in for each patient." value={message} onChange={setMessage} rows={3} />
          </Section>
        </>
      )}
    </>
  );
}
