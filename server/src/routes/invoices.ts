import { Router } from "express";
import { all, get, insert, run, transaction, update, type Row } from "../db.js";
import { invoiceSchema, type InvoiceInput } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse, round2 } from "../util.js";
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

function loadInvoice(id: number) {
  const row = get(`${SELECT} WHERE i.id = :id`, { id });
  if (!row) throw notFound("Invoice");
  return invoiceOut(row);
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
  const id = transaction(() => {
    const newId = insert("invoices", data);
    const number = `INV-${data.issue_date.slice(0, 4)}-${String(newId).padStart(5, "0")}`;
    update("invoices", newId, { invoice_number: number });
    writeItems(newId, items);
    audit(res, "create", "invoice", newId, number);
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
    audit(res, "update", "invoice", id, `${existing.invoice_number} status=${data.status} paid=${data.amount_paid}`);
  });
  res.json(loadInvoice(id));
});

invoicesRouter.delete("/:id", (req, res) => {
  const id = idParam(req.params.id);
  const inv = loadInvoice(id);
  if (inv.status !== "draft") throw new HttpError(409, "Only draft invoices can be deleted. Cancel issued invoices instead.");
  transaction(() => {
    run("DELETE FROM invoices WHERE id = :id", { id });
    audit(res, "delete", "invoice", id, String(inv.invoice_number));
  });
  res.status(204).end();
});
