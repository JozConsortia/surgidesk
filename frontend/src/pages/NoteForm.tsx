import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { ErrorBox, Input, Section, TextArea } from "../components/Fields";
import { todayISO } from "../format";
import type { ClinicalNote } from "../types";
import { toForm, useForm } from "../useForm";

export default function NoteForm() {
  const { patientId, noteId } = useParams();
  const navigate = useNavigate();
  const { form, setForm, set } = useForm({
    patient_id: patientId, note_date: todayISO(), title: "Consultation", history: "", examination: "", assessment: "", plan: "",
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (noteId) api<ClinicalNote>(`/notes/${noteId}`).then((n) => setForm(toForm(n))).catch((e) => setError(e.message));
  }, [noteId, setForm]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const saved = await api<ClinicalNote>(noteId ? `/notes/${noteId}` : "/notes", { method: noteId ? "PUT" : "POST", body: form });
      navigate(`/patients/${saved.patient_id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit}>
      <header className="page-head">
        <h1>{noteId ? "Edit clinical note" : "New clinical note"}</h1>
        <div className="actions">
          <button type="button" className="btn" onClick={() => navigate(-1)}>Cancel</button>
          <button className="btn primary">Save note</button>
        </div>
      </header>
      <ErrorBox error={error} />
      <Section title="SOAP note">
        <div className="form-grid">
          <Input label="Date" type="date" value={form.note_date} onChange={set("note_date")} required />
          <Input label="Title" value={form.title} onChange={set("title")} required />
          <TextArea label="History / Presenting complaint (S)" value={form.history} onChange={set("history")} rows={4} />
          <TextArea label="Examination (O)" value={form.examination} onChange={set("examination")} rows={4} />
          <TextArea label="Assessment / Diagnosis (A)" value={form.assessment} onChange={set("assessment")} rows={3} />
          <TextArea label="Plan (P)" value={form.plan} onChange={set("plan")} rows={3} />
        </div>
      </Section>
    </form>
  );
}
