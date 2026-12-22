import { Router } from "express";
import { requireDoctor } from "../auth.js";
import { all, get, insert, run, transaction, update, type Row } from "../db.js";
import { appointmentSchema, deskSchema } from "../schemas.js";
import { audit, idParam, notFound, nowISO, parse } from "../util.js";
import { loadPatient } from "./patients.js";

export const appointmentsRouter = Router();

const SELECT = `SELECT a.*, p.first_name || ' ' || p.last_name AS patient_name
                FROM appointments a JOIN patients p ON p.id = a.patient_id`;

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
  const data = parse(appointmentSchema, req.body);
  const p = loadPatient(data.patient_id);
  const id = transaction(() => {
    const newId = insert("appointments", { ...data, ...arrival(data.status) });
    audit(res, "create", "appointment", newId, `${p.first_name} ${p.last_name} ${data.start_time}`);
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
  const data = parse(appointmentSchema, req.body);
  loadPatient(data.patient_id);
  // A new day or patient needs a fresh reminder call and medical aid check.
  const moved = data.patient_id !== existing.patient_id || data.start_time !== existing.start_time;
  const reset = moved ? { confirmed: 0, cover_status: "unchecked", cover_reference: null } : {};
  transaction(() => {
    update("appointments", id, { ...data, ...arrival(data.status, existing), ...reset });
    audit(res, "update", "appointment", id, `status=${data.status}`);
  });
  res.json(loadAppointment(id));
});

appointmentsRouter.patch("/:id/desk", (req, res) => {
  const id = idParam(req.params.id);
  const existing = loadAppointment(id);
  const data = parse(deskSchema, req.body);
  transaction(() => {
    update("appointments", id, { ...data, ...(data.status ? arrival(data.status, existing) : {}) });
    audit(res, "update", "appointment", id, Object.entries(data).map(([k, v]) => `${k}=${v}`).join(" "));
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
