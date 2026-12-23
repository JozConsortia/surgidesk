import { useState, type FormEvent } from "react";
import { api, useApi } from "../api";
import type { Location } from "../types";
import { useForm } from "../useForm";
import { Checkbox, ErrorBox, Input, Section } from "./Fields";

const DAYS = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]];
const blank = { name: "", address: "", days: "", active: true };

const dayNames = (days: string) => (days ? DAYS.filter(([d]) => days.includes(d)).map(([, name]) => name).join(", ") : "Any day");

/** The surgeries the doctor works at. */
export default function Locations({ onChange }: { onChange: () => void }) {
  const { data, error: loadError, reload } = useApi<Location[]>("/locations");
  const { form, setForm, set } = useForm(blank);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setEditing(null);
    setForm(blank);
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(editing ? `/locations/${editing}` : "/locations", { method: editing ? "PUT" : "POST", body: form });
      reset();
      reload();
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggleDay = (day: string) => (on: boolean) => set("days")(on ? form.days + day : form.days.replace(day, ""));

  return (
    <Section title="Surgeries">
      <p className="muted">The doctor has one diary across all surgeries, so the same time can't be booked at two places.</p>
      <ErrorBox error={error ?? loadError} />
      <table>
        <thead><tr><th>Name</th><th>Address</th><th>Doctor is there on</th><th>Status</th><th /></tr></thead>
        <tbody>
          {data?.map((l) => (
            <tr key={l.id}>
              <td><strong>{l.name}</strong></td>
              <td className="pre">{l.address ?? "—"}</td>
              <td>{dayNames(l.days)}</td>
              <td>{l.active ? "Open" : <span className="muted">Closed</span>}</td>
              <td className="right">
                <button className="btn small" onClick={() => { setEditing(l.id); setError(null); setForm({ name: l.name, address: l.address ?? "", days: l.days, active: !!l.active }); }}>Edit</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{editing ? "Edit surgery" : "Add a surgery"}</h3>
      <form onSubmit={submit}>
        <div className="form-grid">
          <Input label="Name" value={form.name} onChange={set("name")} required />
          <Input label="Address" value={form.address} onChange={set("address")} />
        </div>
        <p className="muted small">Days the doctor is there (leave all empty for any day)</p>
        <div className="toolbar">
          {DAYS.map(([d, name]) => <Checkbox key={d} label={name} checked={form.days.includes(d)} onChange={toggleDay(d)} />)}
        </div>
        {editing && <Checkbox label="Open for new bookings" checked={form.active} onChange={set("active")} />}
        <div className="actions">
          <button className="btn primary">{editing ? "Save surgery" : "Add surgery"}</button>
          {editing && <button type="button" className="btn" onClick={reset}>Cancel</button>}
        </div>
      </form>
    </Section>
  );
}
