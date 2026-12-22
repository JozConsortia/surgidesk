import { Router } from "express";
import { hashPassword } from "../auth.js";
import { all, get, insert, transaction, update } from "../db.js";
import { staffCreateSchema, staffUpdateSchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse } from "../util.js";

/** Front-desk logins, managed by the doctor. The doctor's own login is not editable here. */
export const staffRouter = Router();

const SELECT = "SELECT id, username, full_name, active FROM users WHERE role = 'assistant'";

function loadStaff(id: number) {
  const row = get(`${SELECT} AND id = :id`, { id });
  if (!row) throw notFound("Staff member");
  return row;
}

staffRouter.get("/", (_req, res) => {
  res.json(all(`${SELECT} ORDER BY active DESC, full_name`));
});

staffRouter.post("/", (req, res) => {
  const { password, ...data } = parse(staffCreateSchema, req.body);
  if (get("SELECT id FROM users WHERE username = :username COLLATE NOCASE", { username: data.username })) {
    throw new HttpError(409, "That username is already in use.");
  }
  const id = transaction(() => {
    const newId = insert("users", { ...data, password_hash: hashPassword(password), role: "assistant" });
    audit(res, "create", "staff", newId, data.username);
    return newId;
  });
  res.status(201).json(loadStaff(id));
});

staffRouter.put("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const existing = loadStaff(id);
  const { password, ...data } = parse(staffUpdateSchema, req.body);
  transaction(() => {
    update("users", id, { ...data, ...(password ? { password_hash: hashPassword(password) } : {}) });
    const changes = [
      data.active !== undefined && (data.active ? "login enabled" : "login disabled"),
      password && "password reset",
      data.full_name && "name updated",
    ].filter(Boolean);
    audit(res, "update", "staff", id, `${existing.username}: ${changes.join(", ")}`);
  });
  res.json(loadStaff(id));
});
