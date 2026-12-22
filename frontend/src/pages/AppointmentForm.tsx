import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { ErrorBox, Input, Section, Select, TextArea, opts } from "../components/Fields";
import PatientSelect from "../components/PatientSelect";
import { todayISO, toLocalInput } from "../format";
import { useIsDoctor } from "../context";
import type { Appointment } from "../types";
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(id ? `/appointments/${id}` : "/appointments", { method: id ? "PUT" : "POST", body: form });
      navigate(isDoctor ? "/appointments" : "/front-desk");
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
          <Select label="Type" value={form.appointment_type} onChange={set("appointment_type")}
            options={opts(["consultation", "follow_up", "procedure", "other"])} />
          <Select label="Status" value={form.status} onChange={set("status")}
            options={opts(["booked", "arrived", "completed", "cancelled", "no_show"])} />
          <Input label="Reason for visit" value={form.reason} onChange={set("reason")} />
          <TextArea label="Booking notes (visible to the front desk)" value={form.notes} onChange={set("notes")} />
        </div>
      </Section>
    </form>
  );
}
