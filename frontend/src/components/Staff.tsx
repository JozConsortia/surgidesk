import { useState, type FormEvent } from "react";
import { api, useApi } from "../api";
import type { StaffMember } from "../types";
import { useForm } from "../useForm";
import { ErrorBox, Input, Section } from "./Fields";

const blank = { full_name: "", username: "", password: "" };

/** Receptionist logins, managed by the doctor. */
export default function Staff({ onChange }: { onChange: () => void }) {
  const { data, error: loadError, reload } = useApi<StaffMember[]>("/staff");
  const { form, setForm, set } = useForm(blank);
  const reset = useForm({ password: "" });
  const [resetting, setResetting] = useState<StaffMember | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (path: string, method: string, body: unknown, done: string) => {
    setError(null);
    setMsg(null);
    try {
      await api(`/staff${path}`, { method, body });
      setMsg(done);
      reload();
      onChange();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await send("", "POST", form, `${form.full_name} can now sign in as “${form.username}”.`)) setForm(blank);
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetting) return;
    if (await send(`/${resetting.id}`, "PUT", reset.form, `Password changed for ${resetting.full_name}.`)) {
      setResetting(null);
      reset.setForm({ password: "" });
    }
  };

  return (
    <Section title="Receptionist logins">
      <p className="muted">
        Receptionists register patients, manage appointments and stock, and handle invoices and payments. They can't see clinical notes,
        allergies, conditions or medications. Give each person their own login.
      </p>
      <ErrorBox error={error ?? loadError} />
      {msg && <div className="success">{msg}</div>}
      {data && data.length > 0 && (
        <table>
          <thead><tr><th>Name</th><th>Username</th><th>Login</th><th /></tr></thead>
          <tbody>
            {data.map((s) => (
              <tr key={s.id}>
                <td>{s.full_name}</td>
                <td className="mono">{s.username}</td>
                <td>{s.active ? "Enabled" : <span className="muted">Disabled</span>}</td>
                <td className="right staff-actions">
                  <button className="btn small" onClick={() => { setResetting(s); reset.setForm({ password: "" }); }}>Reset password</button>{" "}
                  <button className="btn small" onClick={() => send(`/${s.id}`, "PUT", { active: !s.active }, `Login ${s.active ? "disabled" : "enabled"} for ${s.full_name}.`)}>
                    {s.active ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {resetting && (
        <form className="pay-form" onSubmit={savePassword}>
          <Input label={`New password for ${resetting.full_name}`} type="password" value={reset.form.password} onChange={reset.set("password")} required />
          <button className="btn primary">Save password</button>
          <button type="button" className="btn" onClick={() => setResetting(null)}>Cancel</button>
        </form>
      )}
      <h3>Add a receptionist</h3>
      <form className="pay-form" onSubmit={add}>
        <Input label="Full name" value={form.full_name} onChange={set("full_name")} required />
        <Input label="Username" value={form.username} onChange={set("username")} required />
        <Input label="Password (min. 8)" type="password" value={form.password} onChange={set("password")} required />
        <button className="btn primary">Add receptionist</button>
      </form>
    </Section>
  );
}
