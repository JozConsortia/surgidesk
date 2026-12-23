import { Router } from "express";
import { hashPassword } from "../auth.js";
import { all, get, insert, transaction, update } from "../db.js";
import { staffCreateSchema, staffUpdateSchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse, todayISO } from "../util.js";

/** Receptionist logins and activity, for the doctor only. The doctor's own login is not editable here. */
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

/** What each receptionist did on one day: totals per person and every action, newest first. */
staffRouter.get("/activity", (req, res) => {
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date : todayISO();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Invalid date");

  const count = (condition: string) =>
    `(SELECT COUNT(*) FROM audit_log l WHERE l.username = u.username AND substr(l.timestamp, 1, 10) = :date AND ${condition})`;
  const people = all(
    `SELECT u.id, u.username, u.full_name, u.active,
            (SELECT MAX(timestamp) FROM audit_log WHERE username = u.username AND action = 'login') AS last_login,
            ${count("l.action = 'login_failed'")} AS failed_logins,
            ${count("l.action = 'create' AND l.entity = 'patient'")} AS patients,
            ${count("l.action = 'create' AND l.entity = 'appointment'")} AS bookings,
            ${count("l.action = 'check_in'")} AS check_ins,
            ${count("l.action = 'create' AND l.entity = 'invoice'")} AS invoices,
            (SELECT COALESCE(ROUND(SUM(amount), 2), 0) FROM payments WHERE received_by = u.username AND paid_on = :date) AS received,
            (SELECT COALESCE(ROUND(SUM(amount), 2), 0) FROM payments WHERE received_by = u.username AND paid_on = :date AND method = 'cash') AS cash
     FROM users u WHERE u.role = 'assistant' ORDER BY u.active DESC, u.full_name`,
    { date },
  );
  const entries = all(
    `SELECT l.*, u.full_name FROM audit_log l JOIN users u ON u.username = l.username
     WHERE u.role = 'assistant' AND substr(l.timestamp, 1, 10) = :date ORDER BY l.id DESC LIMIT 1000`,
    { date },
  );
  res.json({ date, people, entries });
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
