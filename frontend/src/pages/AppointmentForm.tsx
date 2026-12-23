import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError, useApi } from "../api";
import { ErrorBox, Input, Section, Select, TextArea, opts } from "../components/Fields";
import PatientSelect from "../components/PatientSelect";
import { fmtTime, todayISO, toLocalInput } from "../format";
import { useIsDoctor } from "../context";
import type { Appointment, Location, Unavailability } from "../types";
import { toForm, useForm } from "../useForm";

export default function AppointmentForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const isDoctor = useIsDoctor();
  const { form, setForm, set } = useForm({
    patient_id: params.get("patient_id") ?? "",
    start_time: `${todayISO()}T09:00`,
    duration_minutes: 30,
    location_id: "",
    appointment_type: "consultation",
    status: "booked",
    reason: "",
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id)
      api<Appointment>(`/appointments/${id}`)
        .then((a) => setForm({ ...toForm(a), start_time: toLocalInput(a.start_time) }))
        .catch((e) => setError(e.message));
  }, [id, setForm]);

  const locations = useApi<Location[]>("/locations").data;
  const open = locations?.filter((l) => l.active || String(l.id) === String(form.location_id)) ?? [];
  const day = String(form.start_time).slice(0, 10);

  // For a new booking, suggest the surgery where the doctor is on that day.
  useEffect(() => {
    if (id || !locations || !day) return;
    const active = locations.filter((l) => l.active);
    const weekday = String(new Date(`${day}T00:00:00`).getDay());
    const current = active.find((l) => String(l.id) === String(form.location_id));
    if (current && (!current.days || current.days.includes(weekday))) return;
    const match = active.find((l) => l.days.includes(weekday)) ?? active.find((l) => !l.days) ?? current ?? active[0];
    if (match) set("location_id")(match.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, locations, day]);

  // Show what else is on that day, so a free time is easy to pick.
  const booked = useApi<Appointment[]>(day ? `/appointments?date_from=${day}&date_to=${day}` : null).data;
  const away = useApi<Unavailability[]>("/unavailability").data?.filter(
    (u) => u.start_time < `${day}T23:59:59` && u.end_time > `${day}T00:00:00`,
  );
  const others = booked?.filter((a) => a.start_time.startsWith(day) && String(a.id) !== id && ["booked", "arrived", "completed"].includes(a.status));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const save = (override: boolean) =>
      api(id ? `/appointments/${id}` : "/appointments", { method: id ? "PUT" : "POST", body: { ...form, override } });
    try {
      try {
        await save(false);
      } catch (err) {
        // 409 is a diary conflict, which only the doctor may override.
        if (!(err instanceof ApiError && err.status === 409 && isDoctor && confirm(`${err.message}\n\nBook it anyway?`))) throw err;
        await save(true);
      }
      navigate(isDoctor ? "/appointments" : "/receptionist");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const remove = async () => {
    if (!confirm("Delete this appointment?")) return;
    try {
      await api(`/appointments/${id}`, { method: "DELETE" });
      navigate("/appointments");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit}>
      <header className="page-head">
        <h1>{id ? "Appointment" : "New appointment"}</h1>
        <div className="actions">
          {id && isDoctor && <button type="button" className="btn danger-outline" onClick={remove}>Delete</button>}
          {form.patient_id && <Link className="btn" to={`/patients/${form.patient_id}`}>Patient file</Link>}
          <button type="button" className="btn" onClick={() => navigate(-1)}>Cancel</button>
          <button className="btn primary">Save</button>
        </div>
      </header>
      <ErrorBox error={error} />
      <Section title="Details">
        <div className="form-grid">
          <PatientSelect value={form.patient_id} onChange={set("patient_id")} />
          <Input label="Date & time" type="datetime-local" value={form.start_time} onChange={set("start_time")} required />
          <Input label="Duration (minutes)" type="number" value={form.duration_minutes} onChange={set("duration_minutes")} required />
          <Select label="Surgery" value={form.location_id} onChange={set("location_id")} required
            options={open.map((l) => ({ value: l.id, label: l.name }))} />
          <Select label="Type" value={form.appointment_type} onChange={set("appointment_type")}
            options={opts(["consultation", "follow_up", "procedure", "other"])} />
          <Select label="Status" value={form.status} onChange={set("status")}
            options={opts(["booked", "arrived", "completed", "cancelled", "no_show"])} />
          <Input label="Reason for visit" value={form.reason} onChange={set("reason")} />
          <TextArea label="Booking notes (visible to the receptionist)" value={form.notes} onChange={set("notes")} />
        </div>
      </Section>
      <Section title="Doctor's diary for that day">
        {away?.map((u) => (
          <p key={u.id} className="alert-text">
            Unavailable {u.start_time <= `${day}T00:00:00` ? "from the start of the day" : `from ${fmtTime(u.start_time)}`}{" "}
            {u.end_time >= `${day}T23:59:00` ? "until the end of the day" : `until ${fmtTime(u.end_time)}`}
          </p>
        ))}
        {others?.length === 0 && !away?.length && <p className="muted">Nothing booked yet.</p>}
        {others?.map((a) => (
          <p key={a.id}>
            <strong>{fmtTime(a.start_time)}</strong> <span className="muted">({a.duration_minutes} min)</span> {a.patient_name} · {a.location_name}
          </p>
        ))}
      </Section>
    </form>
  );
}
