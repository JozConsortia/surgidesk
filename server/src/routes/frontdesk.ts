import { Router } from "express";
import { all } from "../db.js";
import { APPOINTMENT_END } from "../schedule.js";
import { HttpError, todayISO } from "../util.js";

export const frontdeskRouter = Router();

/** One day at reception: who is coming, what still needs doing, and money received. */
frontdeskRouter.get("/", (req, res) => {
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date : todayISO();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Invalid date");

  const appointments = all(
    `SELECT a.*, p.first_name || ' ' || p.last_name AS patient_name, p.first_name, p.file_number, p.phone,
            l.name AS location_name, l.address AS location_address,
            EXISTS (SELECT 1 FROM unavailability u WHERE a.start_time < u.end_time AND ${APPOINTMENT_END} > u.start_time) AS doctor_away,
            p.medical_aid_name, p.medical_aid_number,
            (SELECT COALESCE(ROUND(SUM(
                (SELECT COALESCE(SUM(quantity * unit_price), 0) FROM invoice_items WHERE invoice_id = i.id) - i.amount_paid
              ), 2), 0)
             FROM invoices i WHERE i.patient_id = p.id AND i.status = 'issued') AS balance
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN locations l ON l.id = a.location_id
     WHERE substr(a.start_time, 1, 10) = :date
     ORDER BY a.start_time`,
    { date },
  );

  const payments = all(
    `SELECT pay.*, i.invoice_number, p.first_name || ' ' || p.last_name AS patient_name
     FROM payments pay JOIN invoices i ON i.id = pay.invoice_id JOIN patients p ON p.id = i.patient_id
     WHERE pay.paid_on = :date ORDER BY pay.id`,
    { date },
  );

  res.json({ date, appointments, payments });
});
