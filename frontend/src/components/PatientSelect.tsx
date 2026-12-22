import { useApi } from "../api";
import type { Patient } from "../types";
import { Select } from "./Fields";

export default function PatientSelect({
  value,
  onChange,
  disabled,
}: {
  value: string | number;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const { data } = useApi<Patient[]>("/patients");
  if (disabled) {
    const p = data?.find((x) => String(x.id) === String(value));
    return (
      <label className="field">
        <span>Patient</span>
        <input value={p ? `${p.full_name} (${p.file_number})` : "…"} disabled />
      </label>
    );
  }
  return (
    <Select
      label="Patient"
      required
      value={value}
      onChange={onChange}
      placeholder="Select a patient…"
      options={(data ?? []).map((p) => ({ value: p.id, label: `${p.last_name}, ${p.first_name} (${p.file_number})` }))}
    />
  );
}
