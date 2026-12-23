import { useEffect, useState, type FormEvent } from "react";
import { api, useApi } from "../api";
import { ErrorBox, Input, Section, TextArea } from "../components/Fields";
import Locations from "../components/Locations";
import { useApp, useIsDoctor } from "../context";
import { fmtDateTime } from "../format";
import type { AuditEntry } from "../types";
import { toForm, useForm } from "../useForm";

export default function Settings() {
  const { settings, refreshSettings } = useApp();
  const isDoctor = useIsDoctor();
  const { form, setForm, set } = useForm(toForm(settings));
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pw = useForm({ current_password: "", new_password: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const audit = useApi<AuditEntry[]>(isDoctor ? "/audit?limit=100" : null);

  useEffect(() => setForm(toForm(settings)), [settings, setForm]);

  const saveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api("/settings", { method: "PUT", body: form });
      refreshSettings();
      audit.reload();
      setMsg("Practice details saved.");
      setTimeout(() => setMsg(null), 2500);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pw.form.new_password !== pw.form.confirm) {
      setPwError("The new passwords don't match.");
      return;
    }
    try {
      await api("/auth/change-password", {
        method: "POST",
        body: { current_password: pw.form.current_password, new_password: pw.form.new_password },
      });
      pw.setForm({ current_password: "", new_password: "", confirm: "" });
      setPwMsg("Password changed.");
      audit.reload();
    } catch (err) {
      setPwError((err as Error).message);
    }
  };

  return (
    <>
      <header className="page-head"><h1>Settings</h1></header>

      {isDoctor && <form onSubmit={saveSettings}>
        <Section title="Practice details (used on printed documents)" actions={<button className="btn primary">Save</button>}>
          <ErrorBox error={error} />
          {msg && <div className="success">{msg}</div>}
          <div className="form-grid">
            <Input label="Practice name" value={form.practice_name} onChange={set("practice_name")} required />
            <Input label="Doctor's name (as printed)" value={form.doctor_name} onChange={set("doctor_name")} placeholder="Dr A. Surname" />
            <Input label="Qualifications & HPCSA no." value={form.qualifications} onChange={set("qualifications")} placeholder="MBChB · HPCSA MP 0123456" />
            <Input label="Practice number (BHF / PCNS)" value={form.practice_number} onChange={set("practice_number")} />
            <Input label="Phone" value={form.phone} onChange={set("phone")} />
            <Input label="Email" value={form.email} onChange={set("email")} />
            <Input label="Currency symbol" value={form.currency} onChange={set("currency")} />
            <Input label="Travel time between surgeries (minutes)" type="number" value={form.travel_minutes} onChange={set("travel_minutes")} />
            <TextArea label="Address" value={form.address} onChange={set("address")} rows={3} />
            <TextArea label="Banking details (printed on invoices)" value={form.banking_details} onChange={set("banking_details")} rows={3} />
            <TextArea label="Invoice footer" value={form.invoice_footer} onChange={set("invoice_footer")} rows={2} />
          </div>
        </Section>
      </form>}

      {isDoctor && <Locations onChange={audit.reload} />}

      <form onSubmit={changePassword}>
        <Section title="Change password" actions={<button className="btn primary">Change password</button>}>
          <ErrorBox error={pwError} />
          {pwMsg && <div className="success">{pwMsg}</div>}
          <div className="form-grid">
            <Input label="Current password" type="password" value={pw.form.current_password} onChange={pw.set("current_password")} required />
            <Input label="New password (min. 8 characters)" type="password" value={pw.form.new_password} onChange={pw.set("new_password")} required />
            <Input label="Confirm new password" type="password" value={pw.form.confirm} onChange={pw.set("confirm")} required />
          </div>
        </Section>
      </form>

      {isDoctor && <Section title="Audit trail (last 100 changes)">
        <table>
          <thead><tr><th>When</th><th>User</th><th>Action</th><th>Record</th><th>Details</th></tr></thead>
          <tbody>
            {audit.data?.map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{fmtDateTime(a.timestamp)}</td>
                <td>{a.username}</td>
                <td>{a.action}</td>
                <td>{a.entity} {a.entity_id && `#${a.entity_id}`}</td>
                <td className="muted">{a.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>}
    </>
  );
}
