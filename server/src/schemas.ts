import { z } from "zod";

// HTML forms send "" for empty inputs: treat those as null.
const blank = (v: unknown) => (v === "" || v === undefined ? null : v);

const reqStr = z.string({ required_error: "is required" }).trim().min(1, "is required");
const optStr = z.preprocess(blank, z.string().trim().nullable());
const optDate = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date (YYYY-MM-DD)").nullable());
const reqDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date (YYYY-MM-DD)");
const dateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "must be a date and time")
  .transform((v) => `${v.slice(0, 16)}:00`);
const id = z.preprocess(blank, z.coerce.number({ invalid_type_error: "is required" }).int().positive("is required"));

export const loginSchema = z.object({ username: reqStr, password: reqStr });

export const changePasswordSchema = z.object({
  current_password: reqStr,
  new_password: z.string().min(8, "must be at least 8 characters"),
});

export const settingsSchema = z.object({
  practice_name: reqStr,
  doctor_name: optStr,
  qualifications: optStr,
  practice_number: optStr,
  address: optStr,
  phone: optStr,
  email: optStr,
  banking_details: optStr,
  currency: z.preprocess(blank, z.string().trim().nullable()).transform((v) => v ?? "R"),
  invoice_footer: optStr,
});

export const patientSchema = z.object({
  first_name: reqStr,
  last_name: reqStr,
  date_of_birth: optDate,
  sex: optStr,
  id_number: optStr,
  phone: optStr,
  email: optStr,
  address: optStr,
  medical_aid_name: optStr,
  medical_aid_number: optStr,
  allergies: optStr,
  chronic_conditions: optStr,
  current_medications: optStr,
  emergency_contact_name: optStr,
  emergency_contact_phone: optStr,
});

export const appointmentSchema = z.object({
  patient_id: id,
  start_time: dateTime,
  duration_minutes: z.coerce.number().int().positive().default(30),
  appointment_type: z.enum(["consultation", "follow_up", "procedure", "other"]).default("consultation"),
  status: z.enum(["booked", "arrived", "completed", "cancelled", "no_show"]).default("booked"),
  reason: optStr,
  notes: optStr,
});

export const noteSchema = z.object({
  patient_id: id,
  note_date: reqDate,
  title: reqStr,
  history: optStr,
  examination: optStr,
  assessment: optStr,
  plan: optStr,
});

export const invoiceItemSchema = z.object({
  code: optStr,
  description: reqStr,
  quantity: z.coerce.number().positive("must be more than 0").default(1),
  unit_price: z.coerce.number().min(0, "cannot be negative").default(0),
});

export const invoiceSchema = z.object({
  patient_id: id,
  issue_date: reqDate,
  due_date: optDate,
  status: z.enum(["draft", "issued", "paid", "cancelled"]).default("draft"),
  amount_paid: z.preprocess((v) => blank(v) ?? 0, z.coerce.number().min(0)),
  notes: optStr,
  items: z.array(invoiceItemSchema).default([]),
});

export type InvoiceInput = z.infer<typeof invoiceSchema>;
