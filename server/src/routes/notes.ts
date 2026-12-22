import { Router } from "express";
import { all, get, insert, transaction, update } from "../db.js";
import { noteSchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse } from "../util.js";
import { loadPatient } from "./patients.js";

export const notesRouter = Router();

function loadNote(id: number) {
  const row = get("SELECT * FROM clinical_notes WHERE id = :id", { id });
  if (!row) throw notFound("Note");
  return row;
}

notesRouter.get("/", (req, res) => {
  if (typeof req.query.patient_id !== "string") throw new HttpError(400, "patient_id is required");
  res.json(
    all("SELECT * FROM clinical_notes WHERE patient_id = :pid ORDER BY note_date DESC, id DESC", {
      pid: Number(req.query.patient_id),
    }),
  );
});

notesRouter.post("/", (req, res) => {
  const data = parse(noteSchema, req.body);
  loadPatient(data.patient_id);
  const id = transaction(() => {
    const newId = insert("clinical_notes", data);
    audit(res, "create", "note", newId, data.title);
    return newId;
  });
  res.status(201).json(loadNote(id));
});

notesRouter.get("/:id", (req, res) => {
  res.json(loadNote(idParam(req.params.id)));
});

notesRouter.put("/:id", (req, res) => {
  const id = idParam(req.params.id);
  loadNote(id);
  const { patient_id: _ignored, ...data } = parse(noteSchema, req.body);
  transaction(() => {
    update("clinical_notes", id, data);
    audit(res, "update", "note", id, data.title);
  });
  res.json(loadNote(id));
});
