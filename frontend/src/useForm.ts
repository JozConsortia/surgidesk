import { useState } from "react";

// Form values come straight from inputs (mostly strings), so they're loosely typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormValues = Record<string, any>;

export function useForm(initial: FormValues) {
  const [form, setForm] = useState<FormValues>(initial);
  const set = (key: string) => (value: unknown) => setForm((f) => ({ ...f, [key]: value }));
  return { form, setForm, set };
}

/** Replace nulls with "" so inputs stay controlled. */
export const toForm = (obj: object): FormValues =>
  Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v === null ? "" : v]));
