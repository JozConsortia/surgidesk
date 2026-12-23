import { Router } from "express";
import { requireDoctor } from "../auth.js";
import { all, get, transaction, update } from "../db.js";
import { settingsSchema } from "../schemas.js";
import { audit, parse, round2, todayISO } from "../util.js";

export const miscRouter = Router();

const APPOINTMENTS = `SELECT a.*, p.first_name || ' ' || p.last_name AS patient_name, l.name AS location_name
                      FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN locations l ON l.id = a.location_id`;

const INVOICE_TOTAL = "(SELECT COALESCE(SUM(quantity * unit_price), 0) FROM invoice_items WHERE invoice_id = i.id)";

miscRouter.get("/dashboard", requireDoctor, (_req, res) => {
  const today = todayISO();
  const tomorrow = todayISO(1);
  const nextWeek = todayISO(8);
  const monthStart = `${today.slice(0, 7)}-01`;

  const todays = all(`${APPOINTMENTS} WHERE a.start_time >= :today AND a.start_time < :tomorrow ORDER BY a.start_time`, {
    today,
    tomorrow,
  });

  const upcoming = all(
    `${APPOINTMENTS} WHERE a.start_time >= :tomorrow AND a.start_time < :nextWeek
       AND a.status NOT IN ('cancelled', 'no_show') ORDER BY a.start_time LIMIT 15`,
    { tomorrow, nextWeek },
  );

  const outstanding = get<{ n: number; amount: number | null }>(
    `SELECT COUNT(*) AS n, SUM(${INVOICE_TOTAL} - i.amount_paid) AS amount FROM invoices i WHERE i.status = 'issued'`,
  );

  const invoicedThisMonth = get<{ amount: number | null }>(
    `SELECT SUM(${INVOICE_TOTAL}) AS amount FROM invoices i
     WHERE i.status IN ('issued', 'paid') AND i.issue_date >= :monthStart`,
    { monthStart },
  );

  res.json({
    total_patients: get<{ n: number }>("SELECT COUNT(*) AS n FROM patients")?.n ?? 0,
    todays_appointments: todays,
    upcoming_appointments: upcoming,
    outstanding_invoices: outstanding?.n ?? 0,
    outstanding_amount: round2(outstanding?.amount ?? 0),
    invoiced_this_month: round2(invoicedThisMonth?.amount ?? 0),
  });
});

miscRouter.get("/settings", (_req, res) => {
  res.json(get("SELECT * FROM practice_settings WHERE id = 1"));
});

miscRouter.put("/settings", requireDoctor, (req, res) => {
  const data = parse(settingsSchema, req.body);
  transaction(() => {
    update("practice_settings", 1, data);
    audit(res, "update", "settings", 1, "Practice details updated");
  });
  res.json(get("SELECT * FROM practice_settings WHERE id = 1"));
});

miscRouter.get("/audit", requireDoctor, (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, 1000);
  res.json(all("SELECT * FROM audit_log ORDER BY id DESC LIMIT :limit", { limit }));
});
