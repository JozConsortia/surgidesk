// Uses Node's built-in SQLite (node:sqlite, Node 22.13+): no native packages to compile.
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export const db = new DatabaseSync(process.env.DATABASE_FILE ?? "surgidesk.db");
db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS practice_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  practice_name TEXT NOT NULL DEFAULT 'My Medical Practice',
  doctor_name TEXT, qualifications TEXT, practice_number TEXT, address TEXT,
  phone TEXT, email TEXT, banking_details TEXT,
  currency TEXT NOT NULL DEFAULT 'R',
  invoice_footer TEXT
);

CREATE TABLE IF NOT EXISTS patients (
  id INTEGER PRIMARY KEY,
  file_number TEXT UNIQUE,
  first_name TEXT NOT NULL, last_name TEXT NOT NULL,
  date_of_birth TEXT, sex TEXT, id_number TEXT, phone TEXT, email TEXT, address TEXT,
  medical_aid_name TEXT, medical_aid_number TEXT,
  allergies TEXT, chronic_conditions TEXT, current_medications TEXT,
  emergency_contact_name TEXT, emergency_contact_phone TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  appointment_type TEXT NOT NULL DEFAULT 'consultation',
  status TEXT NOT NULL DEFAULT 'booked',
  reason TEXT, notes TEXT
);

CREATE TABLE IF NOT EXISTS clinical_notes (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  note_date TEXT NOT NULL,
  title TEXT NOT NULL,
  history TEXT, examination TEXT, assessment TEXT, plan TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  invoice_number TEXT UNIQUE,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  issue_date TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  amount_paid REAL NOT NULL DEFAULT 0,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  code TEXT,
  description TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  timestamp TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')),
  username TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER,
  summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_appt_start ON appointments(start_time);
CREATE INDEX IF NOT EXISTS idx_invoice_patient ON invoices(patient_id);

INSERT OR IGNORE INTO practice_settings (id) VALUES (1);
`);

export type Row = Record<string, unknown>;

/** Convert JS values into what SQLite accepts (booleans → 0/1, undefined → null). */
function bind(data: Row): Record<string, SQLInputValue> {
  const out: Record<string, SQLInputValue> = {};
  for (const [k, v] of Object.entries(data)) {
    out[k] = v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : (v as SQLInputValue);
  }
  return out;
}

export function all<T = Row>(sql: string, params: Row = {}): T[] {
  return db.prepare(sql).all(bind(params)) as T[];
}

export function get<T = Row>(sql: string, params: Row = {}): T | undefined {
  return db.prepare(sql).get(bind(params)) as T | undefined;
}

export function run(sql: string, params: Row = {}) {
  return db.prepare(sql).run(bind(params));
}

// Column names below always come from zod-validated objects, never raw user keys.
export function insert(table: string, data: Row): number {
  const keys = Object.keys(data);
  const sql = `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${keys.map((k) => `:${k}`).join(", ")})`;
  return Number(run(sql, data).lastInsertRowid);
}

export function update(table: string, id: number, data: Row): void {
  const keys = Object.keys(data);
  if (keys.length === 0) return;
  run(`UPDATE ${table} SET ${keys.map((k) => `${k} = :${k}`).join(", ")} WHERE id = :id`, { ...data, id });
}

export function transaction<T>(fn: () => T): T {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
