import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { ErrorBox, Input, Section, Select, TextArea, opts } from "../components/Fields";
import { useIsDoctor } from "../context";
import type { Patient } from "../types";
import { toForm, useForm } from "../useForm";

const empty = {
  first_name: "", last_name: "", date_of_birth: "", sex: "", id_number: "", phone: "", email: "", address: "",
  medical_aid_name: "", medical_aid_number: "", allergies: "", chronic_conditions: "", current_medications: "",
  emergency_contact_name: "", emergency_contact_phone: "",
};

export default function PatientForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isDoctor = useIsDoctor();
  const { form, setForm, set } = useForm(empty);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (id) api<Patient>(`/patients/${id}`).then((p) => setForm(toForm(p))).catch((e) => setError(e.message));
  }, [id, setForm]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = await api<Patient>(id ? `/patients/${id}` : "/patients", { method: id ? "PUT" : "POST", body: form });
      navigate(`/patients/${saved.id}`);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <header className="page-head">
        <h1>{id ? `Edit patient ${form.file_number ?? ""}` : "New patient"}</h1>
        <div className="actions">
          <button type="button" className="btn" onClick={() => navigate(-1)}>Cancel</button>
          <button className="btn primary" disabled={saving}>{saving ? "Saving…" : "Save patient"}</button>
        </div>
      </header>
      <ErrorBox error={error} />

      <Section title="Personal details">
        <div className="form-grid">
          <Input label="First name" value={form.first_name} onChange={set("first_name")} required />
          <Input label="Last name" value={form.last_name} onChange={set("last_name")} required />
          <Input label="Date of birth" type="date" value={form.date_of_birth} onChange={set("date_of_birth")} />
          <Select label="Sex" value={form.sex} onChange={set("sex")} options={opts(["Male", "Female", "Other"])} placeholder="—" />
          <Input label="SA ID / Passport number" value={form.id_number} onChange={set("id_number")} />
          <Input label="Phone" value={form.phone} onChange={set("phone")} />
          <Input label="Email" type="email" value={form.email} onChange={set("email")} />
          <TextArea label="Address" value={form.address} onChange={set("address")} rows={2} />
        </div>
      </Section>

      <Section title="Medical aid">
        <div className="form-grid">
          <Input label="Medical aid scheme" value={form.medical_aid_name} onChange={set("medical_aid_name")} placeholder="e.g. Discovery, Bonitas, GEMS" />
          <Input label="Membership number" value={form.medical_aid_number} onChange={set("medical_aid_number")} />
        </div>
      </Section>

      {isDoctor && <Section title="Medical background">
        <div className="form-grid">
          <TextArea label="Allergies" value={form.allergies} onChange={set("allergies")} rows={2} />
          <TextArea label="Chronic conditions / Past history" value={form.chronic_conditions} onChange={set("chronic_conditions")} />
          <TextArea label="Current medications" value={form.current_medications} onChange={set("current_medications")} />
        </div>
      </Section>}

      <Section title="Emergency contact">
        <div className="form-grid">
          <Input label="Name & relationship" value={form.emergency_contact_name} onChange={set("emergency_contact_name")} />
          <Input label="Phone" value={form.emergency_contact_phone} onChange={set("emergency_contact_phone")} />
        </div>
      </Section>
    </form>
  );
}
