import { Router } from "express";
import { requireDoctor } from "../auth.js";
import { all, get, insert, run, transaction, update, type Row } from "../db.js";
import { checkSlot, slotOf } from "../schedule.js";
import { bookingSchema, deskSchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, nowISO, parse } from "../util.js";
import { loadPatient } from "./patients.js";

export const appointmentsRouter = Router();

const SELECT = `SELECT a.*, p.first_name || ' ' || p.last_name AS patient_name, l.name AS location_name
                FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN locations l ON l.id = a.location_id`;

export function loadAppointment(id: number) {
  const row = get(`${SELECT} WHERE a.id = :id`, { id });
  if (!row) throw notFound("Appointment");
  return row;
}

/** Arrival time follows the status: set on arrival, cleared if the patient turns out not to be here. */
function arrival(status: string, existing?: Row): Row {
  if (status === "arrived") return { arrived_at: existing?.arrived_at ?? nowISO() };
  return status === "completed" ? {} : { arrived_at: null };
}

const words = (value: unknown) => String(value).replace(/_/g, " ");
const when = (value: unknown) => String(value).slice(0, 16).replace("T", " ");

/** The surgery for a booking. A closed one is only accepted if the appointment is already there. */
function resolveLocation(id: number | null, existing?: Row): number {
  const wanted = id ?? existing?.location_id;
  if (wanted === undefined) return get<{ id: number }>("SELECT id FROM locations WHERE active = 1 ORDER BY id LIMIT 1")!.id;
  const location = get("SELECT * FROM locations WHERE id = :id", { id: wanted });
  if (!location) throw notFound("Surgery");
  if (!location.active && existing?.location_id !== location.id) throw new HttpError(400, "That surgery is closed.");
  return Number(location.id);
}

const TAKES_TIME = ["booked", "arrived"];

/** Say what changed in plain words for the audit trail. */
function describeChanges(before: Row, after: Row): string {
  const changes: string[] = [];
  if (after.start_time !== before.start_time) changes.push(`moved from ${when(before.start_time)} to ${when(after.start_time)}`);
  if (after.location_id !== before.location_id) changes.push(`moved from ${before.location_name} to ${after.location_name}`);
  if (after.status !== before.status) changes.push(`${words(before.status)} → ${words(after.status)}`);
  if (after.confirmed !== before.confirmed) changes.push(after.confirmed ? "confirmed by phone" : "no longer confirmed");
  if (after.notice_status !== before.notice_status && after.notice_status !== "none") {
    changes.push(after.notice_status === "notified" ? "told that the doctor is unavailable" : "no answer when notifying");
  }
  if (after.cover_status !== before.cover_status || after.cover_reference !== before.cover_reference) {
    changes.push(`medical aid ${words(after.cover_status)}${after.cover_reference ? ` (${after.cover_reference})` : ""}`);
  }
  return `${after.patient_name}: ${changes.join(", ") || "details edited"}`;
}

const changeAction = (before: Row, after: Row) =>
  after.status === "arrived" && before.status !== "arrived" ? "check_in" : "update";

appointmentsRouter.get("/", (req, res) => {
  const where: string[] = [];
  const params: Record<string, unknown> = {};
  const { patient_id, date_from, date_to } = req.query;
  if (typeof patient_id === "string") {
    where.push("a.patient_id = :patient_id");
    params.patient_id = Number(patient_id);
  }
  if (typeof date_from === "string" && date_from) {
    where.push("a.start_time >= :date_from");
    params.date_from = date_from;
  }
  if (typeof date_to === "string" && date_to) {
    where.push("a.start_time < date(:date_to, '+1 day')");
    params.date_to = date_to;
  }
  const sql = `${SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY a.start_time`;
  res.json(all(sql, params));
});

appointmentsRouter.post("/", (req, res) => {
  const { override, ...input } = parse(bookingSchema, req.body);
  const data = { ...input, location_id: resolveLocation(input.location_id) };
  const p = loadPatient(data.patient_id);
  const note = TAKES_TIME.includes(data.status) ? checkSlot(res, data, override) : "";
  const id = transaction(() => {
    const newId = insert("appointments", { ...data, ...arrival(data.status) });
    audit(res, "create", "appointment", newId, `${p.first_name} ${p.last_name}: ${when(data.start_time)}${note}`);
    return newId;
  });
  res.status(201).json(loadAppointment(id));
});

appointmentsRouter.get("/:id", (req, res) => {
  res.json(loadAppointment(idParam(req.params.id)));
});

appointmentsRouter.put("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const existing = loadAppointment(id);
  const { override, ...input } = parse(bookingSchema, req.body);
  const data = { ...input, location_id: resolveLocation(input.location_id, existing) };
  loadPatient(data.patient_id);
  // Only check a slot being newly taken, so other details stay editable while a clash is sorted out.
  const sameSlot =
    data.start_time === existing.start_time &&
    data.duration_minutes === existing.duration_minutes &&
    data.location_id === existing.location_id &&
    TAKES_TIME.includes(String(existing.status));
  const note = TAKES_TIME.includes(data.status) && !sameSlot ? checkSlot(res, data, override, id) : "";
  // A new time, surgery or patient needs a fresh reminder call and medical aid check.
  const moved =
    data.patient_id !== existing.patient_id || data.start_time !== existing.start_time || data.location_id !== existing.location_id;
  const reset = moved ? { confirmed: 0, notice_status: "none", cover_status: "unchecked", cover_reference: null } : {};
  transaction(() => {
    update("appointments", id, { ...data, ...arrival(data.status, existing), ...reset });
    const after = loadAppointment(id);
    audit(res, changeAction(existing, after), "appointment", id, describeChanges(existing, after) + note);
  });
  res.json(loadAppointment(id));
});

appointmentsRouter.patch("/:id/desk", (req, res) => {
  const id = idParam(req.params.id);
  const existing = loadAppointment(id);
  const data = parse(deskSchema, req.body);
  // Bringing back a cancelled booking takes the slot again.
  if (data.status === "booked" && !TAKES_TIME.includes(String(existing.status))) checkSlot(res, slotOf(existing), false, id);
  transaction(() => {
    update("appointments", id, { ...data, ...(data.status ? arrival(data.status, existing) : {}) });
    const after = loadAppointment(id);
    audit(res, changeAction(existing, after), "appointment", id, describeChanges(existing, after));
  });
  res.json(loadAppointment(id));
});

appointmentsRouter.delete("/:id", requireDoctor, (req, res) => {
  const id = idParam(req.params.id);
  const a = loadAppointment(id);
  transaction(() => {
    run("DELETE FROM appointments WHERE id = :id", { id });
    audit(res, "delete", "appointment", id, `${a.patient_name} ${a.start_time}`);
  });
  res.status(204).end();
});
