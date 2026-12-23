import { Router } from "express";
import { all, get, insert, run, transaction, type Row } from "../db.js";
import { APPOINTMENT_END } from "../schedule.js";
import { unavailabilitySchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse, todayISO } from "../util.js";

/** Times the doctor is away, and the patients already booked then who must be told. */
export const unavailabilityRouter = Router();

const OVERLAPS = `a.start_time < :end AND ${APPOINTMENT_END} > :start`;

function withPatients(block: Row) {
  const appointments = all(
    `SELECT a.*, p.first_name || ' ' || p.last_name AS patient_name, p.first_name, p.phone, l.name AS location_name
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN locations l ON l.id = a.location_id
     WHERE ${OVERLAPS} AND a.status IN ('booked', 'arrived') ORDER BY a.start_time`,
    { start: block.start_time, end: block.end_time },
  );
  return { ...block, appointments };
}

const period = (b: Row) => `${String(b.start_time).slice(0, 16).replace("T", " ")} to ${String(b.end_time).slice(0, 16).replace("T", " ")}`;

unavailabilityRouter.get("/", (_req, res) => {
  const blocks = all("SELECT * FROM unavailability WHERE end_time > :today ORDER BY start_time", { today: todayISO() });
  res.json(blocks.map(withPatients));
});

unavailabilityRouter.post("/", (req, res) => {
  const data = parse(unavailabilitySchema, req.body);
  if (data.end_time <= data.start_time) throw new HttpError(422, "The end must be after the start.");
  const id = transaction(() => {
    const newId = insert("unavailability", { ...data, created_by: res.locals.user.username });
    audit(res, "create", "unavailable time", newId, period(data));
    return newId;
  });
  res.status(201).json(withPatients(get("SELECT * FROM unavailability WHERE id = :id", { id })!));
});

unavailabilityRouter.delete("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const block = get("SELECT * FROM unavailability WHERE id = :id", { id });
  if (!block) throw notFound("Unavailable time");
  transaction(() => {
    // If the doctor is away again later, these patients must be told again.
    run(`UPDATE appointments AS a SET notice_status = 'none' WHERE ${OVERLAPS}`, { start: block.start_time, end: block.end_time });
    run("DELETE FROM unavailability WHERE id = :id", { id });
    audit(res, "delete", "unavailable time", id, period(block));
  });
  res.status(204).end();
});
