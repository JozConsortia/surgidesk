// Uses Node's built-in SQLite (node:sqlite, Node 22.13+): no native packages to compile.
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export const db = new DatabaseSync(process.env.DATABASE_FILE ?? "surgidesk.db");
db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'assistant',
  active INTEGER NOT NULL DEFAULT 1
);

-- The surgeries the doctor works at. days holds weekday digits (0 = Sunday); empty means any day.
CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  address TEXT,
  days TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS unavailability (
  id INTEGER PRIMARY KEY,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  reason TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS practice_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  practice_name TEXT NOT NULL DEFAULT 'My Medical Practice',
  doctor_name TEXT, qualifications TEXT, practice_number TEXT, address TEXT,
  phone TEXT, email TEXT, banking_details TEXT,
  currency TEXT NOT NULL DEFAULT 'R',
  invoice_footer TEXT,
  travel_minutes INTEGER NOT NULL DEFAULT 30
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
  reason TEXT, notes TEXT,
  confirmed INTEGER NOT NULL DEFAULT 0,
  arrived_at TEXT,
  cover_status TEXT NOT NULL DEFAULT 'unchecked',
  cover_reference TEXT,
  location_id INTEGER REFERENCES locations(id),
  notice_status TEXT NOT NULL DEFAULT 'none'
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

-- Every payment received. invoices.amount_paid is kept equal to the sum of these.
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  paid_on TEXT NOT NULL,
  amount REAL NOT NULL,
  method TEXT NOT NULL,
  reference TEXT,
  received_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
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

CREATE TABLE IF NOT EXISTS stock_items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  unit TEXT NOT NULL DEFAULT 'each',
  reorder_level INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS stock_takes (
  id INTEGER PRIMARY KEY,
  location_id INTEGER NOT NULL REFERENCES locations(id),
  note TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS stock_take_lines (
  stock_take_id INTEGER NOT NULL REFERENCES stock_takes(id),
  item_id INTEGER NOT NULL REFERENCES stock_items(id),
  expected INTEGER NOT NULL,
  counted INTEGER NOT NULL,
  PRIMARY KEY (stock_take_id, item_id)
);

-- Every change in stock. The quantity of an item at a surgery is the sum of its changes there.
CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES stock_items(id),
  location_id INTEGER NOT NULL REFERENCES locations(id),
  kind TEXT NOT NULL,
  change INTEGER NOT NULL,
  note TEXT,
  stock_take_id INTEGER REFERENCES stock_takes(id),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_stock_movement ON stock_movements(location_id, item_id);
CREATE INDEX IF NOT EXISTS idx_appt_start ON appointments(start_time);
CREATE INDEX IF NOT EXISTS idx_invoice_patient ON invoices(patient_id);
CREATE INDEX IF NOT EXISTS idx_payment_invoice ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_date ON payments(paid_on);

INSERT OR IGNORE INTO practice_settings (id) VALUES (1);
INSERT INTO locations (name) SELECT 'Main surgery' WHERE NOT EXISTS (SELECT 1 FROM locations);
`);

/** Upgrade databases created before receptionist logins were added. */
function migrate() {
  const has = (table: string, column: string) =>
    db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);

  if (!has("users", "role")) {
    // Every login that existed before roles is the doctor's.
    db.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'assistant';
             ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
             UPDATE users SET role = 'doctor';`);
  }
  if (!has("appointments", "confirmed")) {
    db.exec(`ALTER TABLE appointments ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 0;
             ALTER TABLE appointments ADD COLUMN arrived_at TEXT;
             ALTER TABLE appointments ADD COLUMN cover_status TEXT NOT NULL DEFAULT 'unchecked';
             ALTER TABLE appointments ADD COLUMN cover_reference TEXT;`);
  }
  if (!has("appointments", "location_id")) {
    db.exec(`ALTER TABLE appointments ADD COLUMN location_id INTEGER REFERENCES locations(id);
             ALTER TABLE appointments ADD COLUMN notice_status TEXT NOT NULL DEFAULT 'none';
             UPDATE appointments SET location_id = (SELECT MIN(id) FROM locations);`);
  }
  if (!has("practice_settings", "travel_minutes")) {
    db.exec("ALTER TABLE practice_settings ADD COLUMN travel_minutes INTEGER NOT NULL DEFAULT 30;");
  }
  // Carry over amounts recorded before payments were itemised.
  db.exec(`INSERT INTO payments (invoice_id, paid_on, amount, method, reference, received_by)
           SELECT id, issue_date, amount_paid, 'other', 'Recorded before payment history', 'system'
           FROM invoices i
           WHERE amount_paid > 0 AND NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = i.id)`);
}
transaction(migrate);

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
