import { Router } from "express";
import type { Response } from "express";
import { isDoctor, requireDoctor } from "../auth.js";
import { all, get, insert, run, transaction, update, type Row } from "../db.js";
import { patientSchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse } from "../util.js";

export const patientsRouter = Router();

function age(dob: string | null): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const t = new Date();
  return t.getFullYear() - y - (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d) ? 1 : 0);
}

// Medical background is the doctor's: the assistant neither sees nor changes it.
const CLINICAL_FIELDS = ["allergies", "chronic_conditions", "current_medications"];

function forRole(res: Response, data: Row): Row {
  if (isDoctor(res)) return data;
  return Object.fromEntries(Object.entries(data).filter(([key]) => !CLINICAL_FIELDS.includes(key)));
}

export function patientOut(res: Response, row: Row) {
  return {
    ...forRole(res, row),
    full_name: `${row.first_name} ${row.last_name}`,
    age: age(row.date_of_birth as string | null),
  };
}

export function loadPatient(id: number) {
  const row = get("SELECT * FROM patients WHERE id = :id", { id });
  if (!row) throw notFound("Patient");
  return row;
}

patientsRouter.get("/", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const rows = q
    ? all(
        `SELECT * FROM patients
         WHERE first_name LIKE :q OR last_name LIKE :q OR file_number LIKE :q
            OR id_number LIKE :q OR phone LIKE :q
            OR (first_name || ' ' || last_name) LIKE :q
         ORDER BY last_name, first_name`,
        { q: `%${q}%` },
      )
    : all("SELECT * FROM patients ORDER BY last_name, first_name");
  res.json(rows.map((row) => patientOut(res, row)));
});

patientsRouter.post("/", (req, res) => {
  const data = parse(patientSchema, req.body);
  const id = transaction(() => {
    const newId = insert("patients", forRole(res, data));
    update("patients", newId, { file_number: `P${String(newId).padStart(5, "0")}` });
    audit(res, "create", "patient", newId, `${data.first_name} ${data.last_name}`);
    return newId;
  });
  res.status(201).json(patientOut(res, loadPatient(id)));
});

patientsRouter.get("/:id", (req, res) => {
  res.json(patientOut(res, loadPatient(idParam(req.params.id))));
});

patientsRouter.put("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const existing = loadPatient(id);
  const data = forRole(res, parse(patientSchema, req.body));
  const changed = Object.keys(data).filter((key) => data[key] !== existing[key]);
  transaction(() => {
    update("patients", id, data);
    // Field names only: the values themselves stay out of the audit trail.
    audit(res, "update", "patient", id, `${data.first_name} ${data.last_name}: ${changed.join(", ").replace(/_/g, " ") || "no changes"}`);
  });
  res.json(patientOut(res, loadPatient(id)));
});

patientsRouter.delete("/:id", requireDoctor, (req, res) => {
  const id = idParam(req.params.id);
  const p = loadPatient(id);
  const linked = get<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM appointments WHERE patient_id = :id)
          + (SELECT COUNT(*) FROM clinical_notes WHERE patient_id = :id)
          + (SELECT COUNT(*) FROM invoices WHERE patient_id = :id) AS n`,
    { id },
  );
  if (linked && linked.n > 0) {
    throw new HttpError(409, "This patient has clinical or billing records and cannot be deleted. Medical records must be retained.");
  }
  transaction(() => {
    run("DELETE FROM patients WHERE id = :id", { id });
    audit(res, "delete", "patient", id, `${p.first_name} ${p.last_name}`);
  });
  res.status(204).end();
});
