import { Router } from "express";
import { all, get, insert, run, transaction, update } from "../db.js";
import { appointmentSchema } from "../schemas.js";
import { audit, idParam, notFound, parse } from "../util.js";
import { loadPatient } from "./patients.js";

export const appointmentsRouter = Router();

const SELECT = `SELECT a.*, p.first_name || ' ' || p.last_name AS patient_name
                FROM appointments a JOIN patients p ON p.id = a.patient_id`;

export function loadAppointment(id: number) {
  const row = get(`${SELECT} WHERE a.id = :id`, { id });
  if (!row) throw notFound("Appointment");
  return row;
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
    const newId = insert("appointments", data);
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
  loadAppointment(id);
  const data = parse(appointmentSchema, req.body);
  loadPatient(data.patient_id);
  transaction(() => {
    update("appointments", id, data);
    audit(res, "update", "appointment", id, `status=${data.status}`);
  });
  res.json(loadAppointment(id));
});

appointmentsRouter.delete("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const a = loadAppointment(id);
  transaction(() => {
    run("DELETE FROM appointments WHERE id = :id", { id });
    audit(res, "delete", "appointment", id, `${a.patient_name} ${a.start_time}`);
  });
  res.status(204).end();
});
