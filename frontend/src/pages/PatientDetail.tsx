import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, useApi } from "../api";
import { Badge, ErrorBox, Loading, Section } from "../components/Fields";
import { useApp, useIsDoctor } from "../context";
import { fmtDate, fmtDateTime, fmtMoney, label } from "../format";
import type { Appointment, ClinicalNote, Invoice, Patient } from "../types";

type Tab = "notes" | "appointments" | "invoices";

export default function PatientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { settings } = useApp();
  const isDoctor = useIsDoctor();
  const [params] = useSearchParams();
  const tabs: Tab[] = isDoctor ? ["notes", "appointments", "invoices"] : ["appointments", "invoices"];
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t === params.get("tab")) ?? tabs[0]);
  const [actionError, setActionError] = useState<string | null>(null);

  const patient = useApi<Patient>(`/patients/${id}`);
  const notes = useApi<ClinicalNote[]>(isDoctor ? `/notes?patient_id=${id}` : null);
  const appointments = useApi<Appointment[]>(`/appointments?patient_id=${id}`);
  const invoices = useApi<Invoice[]>(`/invoices?patient_id=${id}`);

  const p = patient.data;
  if (patient.error) return <ErrorBox error={patient.error} />;
  if (!p) return <Loading />;

  const remove = async () => {
    if (!confirm(`Delete patient ${p.full_name}? This cannot be undone.`)) return;
    try {
      await api(`/patients/${p.id}`, { method: "DELETE" });
      navigate("/patients");
    } catch (e) {
      setActionError((e as Error).message);
    }
  };

  const counts: Record<Tab, number> = {
    notes: notes.data?.length ?? 0,
    appointments: appointments.data?.length ?? 0,
    invoices: invoices.data?.length ?? 0,
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{p.full_name}</h1>
          <p className="muted">
            <span className="mono">{p.file_number}</span> · {p.age != null ? `${p.age} yrs` : "Age unknown"} {p.sex && `· ${p.sex}`} · DOB {fmtDate(p.date_of_birth)}
          </p>
        </div>
        <div className="actions">
          <Link className="btn" to={`/patients/${p.id}/edit`}>Edit</Link>
          {isDoctor && <button className="btn danger-outline" onClick={remove}>Delete</button>}
        </div>
      </header>
      <ErrorBox error={actionError} />

      {p.allergies && <div className="allergy-banner">⚠ Allergies: {p.allergies}</div>}

      <div className="grid-3">
        <Section title="Contact">
          <dl>
            <dt>Phone</dt><dd>{p.phone ?? "—"}</dd>
            <dt>Email</dt><dd>{p.email ?? "—"}</dd>
            <dt>ID number</dt><dd>{p.id_number ?? "—"}</dd>
            <dt>Address</dt><dd className="pre">{p.address ?? "—"}</dd>
            <dt>Emergency</dt><dd>{p.emergency_contact_name ?? "—"} {p.emergency_contact_phone}</dd>
          </dl>
        </Section>
        <Section title="Medical aid">
          <dl>
            <dt>Scheme</dt><dd>{p.medical_aid_name ?? "—"}</dd>
            <dt>Member no.</dt><dd>{p.medical_aid_number ?? "—"}</dd>
          </dl>
        </Section>
        {isDoctor && (
          <Section title="Medical background">
            <dl>
              <dt>Conditions</dt><dd className="pre">{p.chronic_conditions ?? "—"}</dd>
              <dt>Medications</dt><dd className="pre">{p.current_medications ?? "—"}</dd>
            </dl>
          </Section>
        )}
      </div>

      <div className="tabs">
        {tabs.map((t) => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {label(t)} <span className="count">{counts[t]}</span>
          </button>
        ))}
      </div>

      <div className="card">
        {tab === "notes" && (
          <>
            <div className="card-head"><h2>Clinical notes</h2><Link className="btn primary" to={`/patients/${p.id}/notes/new`}>+ Note</Link></div>
            {notes.data?.length === 0 && <p className="muted">No notes yet.</p>}
            {notes.data?.map((n) => (
              <article key={n.id} className="note">
                <div className="note-head">
                  <strong>{n.title}</strong>
                  <span className="muted">{fmtDate(n.note_date)} · <Link to={`/notes/${n.id}`}>Edit</Link></span>
                </div>
                {n.history && <p><b>History:</b> <span className="pre">{n.history}</span></p>}
                {n.examination && <p><b>Examination:</b> <span className="pre">{n.examination}</span></p>}
                {n.assessment && <p><b>Assessment:</b> <span className="pre">{n.assessment}</span></p>}
                {n.plan && <p><b>Plan:</b> <span className="pre">{n.plan}</span></p>}
              </article>
            ))}
          </>
        )}

        {tab === "appointments" && (
          <>
            <div className="card-head"><h2>Appointments</h2><Link className="btn primary" to={`/appointments/new?patient_id=${p.id}`}>+ Appointment</Link></div>
            <table className="hover">
              <thead><tr><th>Date</th><th>Surgery</th><th>Type</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                {appointments.data?.slice().reverse().map((a) => (
                  <tr key={a.id} onClick={() => navigate(`/appointments/${a.id}`)}>
                    <td>{fmtDateTime(a.start_time)}</td><td>{a.location_name}</td><td>{label(a.appointment_type)}</td><td>{a.reason ?? "—"}</td><td><Badge value={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {tab === "invoices" && (
          <>
            <div className="card-head"><h2>Invoices</h2><Link className="btn primary" to={`/invoices/new?patient_id=${p.id}`}>+ Invoice</Link></div>
            <table className="hover">
              <thead><tr><th>Number</th><th>Date</th><th>Total</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>
                {invoices.data?.map((i) => (
                  <tr key={i.id} onClick={() => navigate(`/invoices/${i.id}`)}>
                    <td className="mono">{i.invoice_number}</td><td>{fmtDate(i.issue_date)}</td>
                    <td>{fmtMoney(i.total, settings.currency)}</td><td>{fmtMoney(i.balance, settings.currency)}</td><td><Badge value={i.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </>
  );
}
