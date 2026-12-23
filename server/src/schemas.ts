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

const username = reqStr.pipe(z.string().regex(/^[A-Za-z0-9._-]{3,40}$/, "must be 3–40 letters, numbers, dots, dashes or underscores"));

export const staffCreateSchema = z.object({
  username,
  full_name: reqStr,
  password: z.string().min(8, "must be at least 8 characters"),
});

export const staffUpdateSchema = z.object({
  full_name: reqStr.optional(),
  active: z.boolean().optional(),
  password: z.string().min(8, "must be at least 8 characters").optional(),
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
  travel_minutes: z.coerce.number().int().min(0).max(600).optional(),
});

export const locationSchema = z.object({
  name: reqStr,
  address: optStr,
  days: z.string().regex(/^[0-6]{0,7}$/).default(""),
  active: z.boolean().default(true),
});

export const unavailabilitySchema = z.object({
  start_time: dateTime,
  end_time: dateTime,
  reason: optStr,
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
  duration_minutes: z.coerce.number().int().positive().max(720, "must be 12 hours or less").default(30),
  // Left out: the first open surgery
  location_id: z.preprocess(blank, z.coerce.number().int().positive().nullable()),
  appointment_type: z.enum(["consultation", "follow_up", "procedure", "other"]).default("consultation"),
  status: z.enum(["booked", "arrived", "completed", "cancelled", "no_show"]).default("booked"),
  reason: optStr,
  notes: optStr,
});

const appointmentStatus = appointmentSchema.shape.status.removeDefault();

/** Saving the booking form; the doctor can override a conflict. */
export const bookingSchema = appointmentSchema.extend({ override: z.boolean().default(false) });

/** The quick actions on the Receptionist screen; only the fields sent are changed. */
export const deskSchema = z.object({
  status: appointmentStatus.optional(),
  confirmed: z.boolean().optional(),
  cover_status: z.enum(["unchecked", "verified", "problem"]).optional(),
  notice_status: z.enum(["none", "notified", "no_answer"]).optional(),
  cover_reference: z.string().trim().max(200).nullable().optional(),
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
  notes: optStr,
  items: z.array(invoiceItemSchema).default([]),
});

export const paymentSchema = z.object({
  amount: z.coerce.number().min(0.01, "must be more than 0"),
  method: z.enum(["cash", "card", "eft", "medical_aid"]),
  reference: optStr,
});

// Counts come from text inputs: "" must be refused, not read as 0.
const wholeNumber = z.preprocess(
  (v) => (blank(v) === null ? NaN : v),
  z.coerce.number({ invalid_type_error: "must be a whole number" }).int("must be a whole number").min(0, "cannot be negative").max(1_000_000),
);
/** An optional number: left empty means 0. */
const count = z.preprocess((v) => blank(v) ?? 0, wholeNumber);

export const stockItemUpdateSchema = z.object({
  name: reqStr,
  unit: z.preprocess(blank, z.string().trim().max(40).nullable()).transform((v) => v ?? "each"),
  reorder_level: count,
  active: z.boolean().optional(),
});

/** A new item, with what is on the shelf at one surgery. */
export const stockItemSchema = stockItemUpdateSchema.omit({ active: true }).extend({ location_id: id, quantity: count });

export const stockMovementSchema = z.object({
  location_id: id,
  kind: z.enum(["received", "used", "written_off"]),
  quantity: wholeNumber.refine((n) => n > 0, "must be more than 0"),
  note: optStr,
});

export const stockTakeSchema = z.object({
  location_id: id,
  note: optStr,
  lines: z.array(z.object({ item_id: id, expected: wholeNumber, counted: wholeNumber })).min(1, "count at least one item"),
});

export type InvoiceInput = z.infer<typeof invoiceSchema>;
