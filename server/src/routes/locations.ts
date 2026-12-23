import { Router } from "express";
import { requireDoctor } from "../auth.js";
import { all, get, insert, transaction, update } from "../db.js";
import { locationSchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse } from "../util.js";

/** The surgeries (practice locations) the doctor works at. */
export const locationsRouter = Router();

function checkName(name: string, ignoreId = 0) {
  if (get("SELECT id FROM locations WHERE name = :name COLLATE NOCASE AND id <> :ignoreId", { name, ignoreId })) {
    throw new HttpError(409, "There is already a surgery with that name.");
  }
}

const load = (id: number) => {
  const row = get("SELECT * FROM locations WHERE id = :id", { id });
  if (!row) throw notFound("Surgery");
  return row;
};

locationsRouter.get("/", (_req, res) => {
  res.json(all("SELECT * FROM locations ORDER BY active DESC, id"));
});

locationsRouter.post("/", requireDoctor, (req, res) => {
  const data = parse(locationSchema, req.body);
  checkName(data.name);
  const id = transaction(() => {
    const newId = insert("locations", data);
    audit(res, "create", "surgery", newId, data.name);
    return newId;
  });
  res.status(201).json(load(id));
});

locationsRouter.put("/:id", requireDoctor, (req, res) => {
  const id = idParam(req.params.id);
  load(id);
  const data = parse(locationSchema, req.body);
  checkName(data.name, id);
  if (!data.active && !get("SELECT id FROM locations WHERE active = 1 AND id <> :id", { id })) {
    throw new HttpError(409, "At least one surgery must stay open.");
  }
  transaction(() => {
    update("locations", id, data);
    audit(res, "update", "surgery", id, `${data.name}${data.active ? "" : " (closed)"}`);
  });
  res.json(load(id));
});
