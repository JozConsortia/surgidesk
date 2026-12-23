import { Router, type Response } from "express";
import { isDoctor, requireDoctor } from "../auth.js";
import { all, get, insert, run, transaction, update, type Row } from "../db.js";
import { invoiceSchema, paymentSchema, type InvoiceInput } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse, round2, todayISO } from "../util.js";
import { loadPatient } from "./patients.js";

export const invoicesRouter = Router();

interface Item {
  id?: number;
  code: string | null;
  description: string;
  quantity: number;
  unit_price: number;
}

const SELECT = `SELECT i.*, p.first_name || ' ' || p.last_name AS patient_name
                FROM invoices i JOIN patients p ON p.id = i.patient_id`;

type InvoiceRow = Row & { items: Item[]; total: number; balance: number };

function invoiceOut(row: Row): InvoiceRow {
  const items = all<Item>(
    "SELECT id, code, description, quantity, unit_price FROM invoice_items WHERE invoice_id = :id ORDER BY id",
    { id: row.id },
  );
  const total = round2(items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0));
  return { ...row, items, total, balance: round2(total - Number(row.amount_paid ?? 0)) };
}

function loadInvoice(id: number): InvoiceRow & { payments: Row[] } {
  const row = get(`${SELECT} WHERE i.id = :id`, { id });
  if (!row) throw notFound("Invoice");
  const payments = all("SELECT * FROM payments WHERE invoice_id = :id ORDER BY id", { id });
  return { ...invoiceOut(row), payments };
}

/** Recalculate amount_paid from the payments and keep issued/paid in step with the balance. */
function syncPaid(id: number) {
  const paid = get<{ n: number }>("SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE invoice_id = :id", { id })?.n ?? 0;
  update("invoices", id, { amount_paid: round2(paid) });
  const inv = loadInvoice(id);
  if (inv.status === "issued" && inv.total > 0 && inv.balance <= 0) update("invoices", id, { status: "paid" });
  if (inv.status === "paid" && inv.balance > 0) update("invoices", id, { status: "issued" });
}

/** The assistant prepares and issues invoices; cancelling or writing off is the doctor's decision. */
function checkAssistantStatus(res: Response, from: string, to: string) {
  if (isDoctor(res) || to === from || (from === "draft" && to === "issued")) return;
  throw new HttpError(403, "Only the doctor can change an invoice to this status. Use “Record payment” when a patient pays.");
}

function validateRefs(data: InvoiceInput) {
  loadPatient(data.patient_id);
  if ((data.status === "issued" || data.status === "paid") && data.items.length === 0) {
    throw new HttpError(400, "An issued invoice needs at least one line item.");
  }
}

function writeItems(invoiceId: number, items: InvoiceInput["items"]) {
  run("DELETE FROM invoice_items WHERE invoice_id = :id", { id: invoiceId });
  for (const item of items) insert("invoice_items", { ...item, invoice_id: invoiceId });
}

const itemKey = (items: Item[]) =>
  JSON.stringify(items.map((i) => [i.code ?? null, i.description, Number(i.quantity), Number(i.unit_price)]));

invoicesRouter.get("/", (req, res) => {
  const where: string[] = [];
  const params: Record<string, unknown> = {};
  if (typeof req.query.patient_id === "string") {
    where.push("i.patient_id = :patient_id");
    params.patient_id = Number(req.query.patient_id);
  }
  if (typeof req.query.status === "string" && req.query.status) {
    where.push("i.status = :status");
    params.status = req.query.status;
  }
  const sql = `${SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY i.issue_date DESC, i.id DESC`;
  res.json(all(sql, params).map(invoiceOut));
});

invoicesRouter.post("/", (req, res) => {
  const { items, ...data } = parse(invoiceSchema, req.body);
  validateRefs({ ...data, items });
  checkAssistantStatus(res, "draft", data.status);
  const id = transaction(() => {
    const newId = insert("invoices", data);
    const number = `INV-${data.issue_date.slice(0, 4)}-${String(newId).padStart(5, "0")}`;
    update("invoices", newId, { invoice_number: number });
    writeItems(newId, items);
    const created = loadInvoice(newId);
    audit(res, "create", "invoice", newId, `${number} ${created.patient_name}: ${created.status}, total ${created.total.toFixed(2)}`);
    return newId;
  });
  res.status(201).json(loadInvoice(id));
});

invoicesRouter.get("/:id", (req, res) => {
  res.json(loadInvoice(idParam(req.params.id)));
});

invoicesRouter.put("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const existing = loadInvoice(id);
  const { items, ...data } = parse(invoiceSchema, req.body);
  validateRefs({ ...data, items });

  checkAssistantStatus(res, String(existing.status), data.status);

  const wasDraft = existing.status === "draft";
  if (!wasDraft) {
    // Once issued, only payment, status, dates and notes may change; the billed lines are locked.
    if (itemKey(existing.items) !== itemKey(items as Item[]) || data.patient_id !== existing.patient_id) {
      throw new HttpError(409, "Issued invoices cannot have their patient or line items changed. Cancel it and create a new one.");
    }
  }

  transaction(() => {
    update("invoices", id, data);
    if (wasDraft) writeItems(id, items);
    const after = loadInvoice(id);
    if (after.status === "issued" && after.total > 0 && after.balance <= 0) {
      update("invoices", id, { status: "paid" });
    }
    const saved = loadInvoice(id);
    const change = saved.status === existing.status ? "details edited" : `${existing.status} → ${saved.status}`;
    audit(res, "update", "invoice", id, `${existing.invoice_number} ${existing.patient_name}: ${change}, total ${saved.total.toFixed(2)}`);
  });
  res.json(loadInvoice(id));
});

invoicesRouter.post("/:id/payments", (req, res) => {
  const id = idParam(req.params.id);
  const inv = loadInvoice(id);
  const data = parse(paymentSchema, req.body);
  const amount = round2(data.amount);
  if (inv.status !== "issued") throw new HttpError(409, "Payments can only be recorded on an issued invoice.");
  if (amount > inv.balance) throw new HttpError(400, "The payment is more than the balance due.");
  transaction(() => {
    const paymentId = insert("payments", { ...data, amount, invoice_id: id, paid_on: todayISO(), received_by: res.locals.user.username });
    syncPaid(id);
    audit(res, "create", "payment", paymentId, `${inv.invoice_number} ${inv.patient_name}: ${amount.toFixed(2)} by ${data.method.replace("_", " ")}`);
  });
  res.status(201).json(loadInvoice(id));
});

invoicesRouter.delete("/:id/payments/:paymentId", requireDoctor, (req, res) => {
  const id = idParam(req.params.id);
  const paymentId = idParam(req.params.paymentId);
  const inv = loadInvoice(id);
  const payment = get("SELECT * FROM payments WHERE id = :paymentId AND invoice_id = :id", { paymentId, id });
  if (!payment) throw notFound("Payment");
  transaction(() => {
    run("DELETE FROM payments WHERE id = :paymentId", { paymentId });
    syncPaid(id);
    audit(res, "delete", "payment", paymentId, `${inv.invoice_number} ${inv.patient_name}: ${payment.method} ${Number(payment.amount).toFixed(2)} received by ${payment.received_by}`);
  });
  res.json(loadInvoice(id));
});

invoicesRouter.delete("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const inv = loadInvoice(id);
  if (inv.status !== "draft") throw new HttpError(409, "Only draft invoices can be deleted. Cancel issued invoices instead.");
  if (inv.payments.length > 0) throw new HttpError(409, "This invoice has payments recorded and cannot be deleted.");
  transaction(() => {
    run("DELETE FROM invoices WHERE id = :id", { id });
    audit(res, "delete", "invoice", id, String(inv.invoice_number));
  });
  res.status(204).end();
});
