# SurgiDesk: practice management for a South African solo doctor

SurgiDesk keeps a solo doctor's records in one place: patient files, appointments, clinical notes and billing. It prints invoices on the practice letterhead. Dates and amounts use South African formatting (R, en-ZA).

- **Frontend:** React 19 + TypeScript + Vite (`frontend/`)
- **Backend:** Express 5 + TypeScript, SQLite through Node's built-in `node:sqlite` (`server/`)

## Modules

| Module | What it does |
|---|---|
| Dashboard | Shows today's appointments, the coming week, the amount invoiced this month, and outstanding invoices |
| Receptionist | The receptionist's home screen for any day: check-in and waiting times, reminder calls, medical aid checks with a reference number, what each patient owes, and a cash-up of payments by method. Refreshes every 30 seconds |
| Patients | Patient files with automatic file numbers (P00001…). Holds SA ID, medical aid scheme and number, allergies (shown as a red banner), conditions, medications and an emergency contact |
| Clinical notes | SOAP notes (history, examination, assessment, plan) for each patient |
| Appointments | Weekly view grouped by day. Each visit has a type (consultation, follow-up, procedure, other) and a status (booked → arrived → completed / no-show) |
| Doctor unavailable | Block days or hours when the doctor is away, then work through the patients already booked: WhatsApp message, result, rebook or cancel |
| Stock | What is on the shelf at each surgery, with a reorder level per item. Record stock received, used or written off, do a stock take (type what you counted, see the differences, save), and look back at past stock takes and every change |
| Billing | Invoices with numbered line items (INV-2026-00001) and a tariff code for each line, plus payments (cash, card, EFT, medical aid) with who received them, balances, and draft → issued → paid |
| Printing | **Invoice** on the practice letterhead, with BHF practice number and banking details. Use "Print / Save as PDF" |
| Monitor receptionists | For the doctor only: what each receptionist did on any day (sign-ins, check-ins, bookings, invoices, money received and every action), and their logins |
| Settings | Practice letterhead details, banking details, currency, password change, and the audit trail |

### Who can do what
The doctor is the **Super Admin** and adds a login for each **Receptionist** under **Monitor receptionists**. The server enforces these limits, not only the screens.

| | Super Admin (doctor) | Receptionist |
|---|---|---|
| Register patients; edit contact, medical aid and emergency details | ✓ | ✓ |
| Book, reschedule, check in and cancel appointments | ✓ | ✓ |
| Block the doctor's time and notify patients | ✓ | ✓ |
| Book over a diary conflict; set up surgeries | ✓ | – |
| Record stock and do stock takes | ✓ | ✓ |
| Remove items from the stock list | ✓ | – |
| Create and issue invoices, record payments, cash-up | ✓ | ✓ |
| Clinical notes, allergies, conditions, medications | ✓ | – |
| Cancel invoices, remove payments, delete patients or appointments | ✓ | – |
| Dashboard, receptionist monitoring and logins, practice details, audit trail | ✓ | – |

The receptionist can read an appointment's reason and booking notes, so keep clinical detail in the clinical notes.

### Record-keeping rules the system enforces
- Patients who have any clinical or billing record can't be deleted.
- There is one diary for the doctor across all surgeries. A booking is refused if it overlaps another one, leaves too little travel time between surgeries, falls on a day the doctor isn't at that surgery, or is in a blocked period. Only the doctor can override this, and the audit trail records it.
- Stock quantities are always the sum of the recorded changes. A stock take records the difference instead of overwriting the old figure.
- The stock list does not track batch numbers or expiry dates, and does not replace the register the law requires for scheduled medicines.
- WhatsApp links open with the message typed in; a person still presses send. Messages never mention the reason for the visit.
- Once an invoice is issued, its line items and patient are locked. Cancel it and create a new one instead.
- The amount paid on an invoice is always the sum of its recorded payments, dated the day they are entered.
- Only draft invoices without payments can be deleted. When an issued invoice is fully paid, it is marked **paid** automatically.
- Every create, update, delete and sign-in is written to the audit trail, along with who did it and when. Opening a file without changing it is not recorded.

## Running it

You need **Node.js 22.13 or newer**.

```powershell
# Terminal 1: API on http://localhost:8000
cd server
npm install
npm run dev

# Terminal 2: web app on http://localhost:5173
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and sign in with **doctor / changeme123**. Then do these two things first:
1. **Settings → Change password**
2. **Settings → Practice details.** Fill in the doctor's name, qualifications, practice number, address and banking details so they appear on printed documents.

The data is stored in `server/surgidesk.db`. **Back this file up regularly**, for example by copying it to an external drive or cloud storage every day.

## Configuration (environment variables for the server)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8000` | API port |
| `DATABASE_FILE` | `surgidesk.db` | Path of the SQLite database |
| `JWT_SECRET` | *(placeholder)* | **Set a long random value in production** |
| `TOKEN_HOURS` | `12` | How long a login lasts |
| `DOCTOR_USERNAME` / `DOCTOR_PASSWORD` / `DOCTOR_NAME` | `doctor` / `changeme123` / `Doctor` | The first login, created when the database is first set up |
| `CORS_ORIGINS` | `http://localhost:5173` | Allowed web origins |

## Before using it with real patients
- Set `JWT_SECRET`, change the default password, and serve the app over **HTTPS** if it can be reached from outside this computer.
- Back up the database automatically.
- Check your obligations under **POPIA** (health information is "special personal information") and the **HPCSA** record-keeping guidelines, which generally require keeping records for at least 6 years.
- Amounts are stored as decimal numbers. That's fine for a single practice, but switch to whole cents if you add VAT or accounting exports.

## Ideas for later
- SMS or email appointment reminders
- File uploads (scans, signed consent forms, pathology results)
- Referral letters and sick notes generated from templates
- ICD-10 codes on invoice lines, and VAT once the practice is VAT-registered
- Reports: monthly revenue, and income by medical aid
