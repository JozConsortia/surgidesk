import type { ReactNode } from "react";

type Value = string | number | null | undefined;

interface BaseProps {
  label: string;
  required?: boolean;
  full?: boolean;
}

export function Input({
  label,
  value,
  onChange,
  type = "text",
  required,
  full,
  placeholder,
}: BaseProps & { value: Value; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <label className={full ? "field full" : "field"}>
      <span>
        {label}
        {required && <b className="req"> *</b>}
      </span>
      <input
        type={type}
        value={value ?? ""}
        required={required}
        placeholder={placeholder}
        step={type === "number" ? "any" : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  rows = 3,
  required,
  full = true,
}: BaseProps & { value: Value; onChange: (v: string) => void; rows?: number }) {
  return (
    <label className={full ? "field full" : "field"}>
      <span>
        {label}
        {required && <b className="req"> *</b>}
      </span>
      <textarea rows={rows} value={value ?? ""} required={required} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  required,
  full,
  placeholder,
}: BaseProps & {
  value: Value;
  onChange: (v: string) => void;
  options: { value: string | number; label: string }[];
  placeholder?: string;
}) {
  return (
    <label className={full ? "field full" : "field"}>
      <span>
        {label}
        {required && <b className="req"> *</b>}
      </span>
      <select value={value ?? ""} required={required} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export const opts = (values: string[]) =>
  values.map((v) => ({ value: v, label: v.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) }));

export function Badge({ value }: { value: string }) {
  return <span className={`badge badge-${value}`}>{value.replace(/_/g, " ")}</span>;
}

export function ErrorBox({ error }: { error: string | null }) {
  return error ? <div className="error">{error}</div> : null;
}

export function Loading() {
  return <p className="muted">Loading…</p>;
}
