export interface User {
  id: number;
  username: string;
  full_name: string;
  role: "doctor" | "assistant";
}

export interface StaffMember {
  id: number;
  username: string;
  full_name: string;
  active: number;
}

export interface StaffDay extends StaffMember {
  last_login: string | null;
  failed_logins: number;
  patients: number;
  bookings: number;
  check_ins: number;
  invoices: number;
  received: number;
  cash: number;
}

export interface StaffActivity {
  date: string;
  people: StaffDay[];
  entries: (AuditEntry & { full_name: string })[];
}

export interface PracticeSettings {
  practice_name: string;
  doctor_name: string | null;
  qualifications: string | null;
  practice_number: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  banking_details: string | null;
  currency: string;
  invoice_footer: string | null;
  travel_minutes: number;
}

export interface Location {
  id: number;
  name: string;
  address: string | null;
  days: string;
  active: number;
}

export interface Patient {
  id: number;
  file_number: string | null;
  full_name: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  age: number | null;
  sex: string | null;
  id_number: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  medical_aid_name: string | null;
  medical_aid_number: string | null;
  // Only sent to the doctor
  allergies?: string | null;
  chronic_conditions?: string | null;
  current_medications?: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  created_at: string;
}

export interface Appointment {
  id: number;
  patient_id: number;
  patient_name: string;
  start_time: string;
  duration_minutes: number;
  appointment_type: string;
  status: string;
  reason: string | null;
  notes: string | null;
  confirmed: number;
  arrived_at: string | null;
  cover_status: string;
  cover_reference: string | null;
  location_id: number;
  location_name: string;
  notice_status: string;
}

export interface AffectedAppointment extends Appointment {
  first_name: string;
  phone: string | null;
}

/** Time the doctor is away, with the patients still booked then. */
export interface Unavailability {
  id: number;
  start_time: string;
  end_time: string;
  reason: string | null;
  created_by: string;
  appointments: AffectedAppointment[];
}

/** An appointment with what the receptionist needs to know about the patient. */
export interface DeskAppointment extends Appointment {
  first_name: string;
  location_address: string | null;
  doctor_away: number;
  file_number: string | null;
  phone: string | null;
  medical_aid_name: string | null;
  medical_aid_number: string | null;
  balance: number;
}

export interface Payment {
  id: number;
  invoice_id: number;
  paid_on: string;
  amount: number;
  method: string;
  reference: string | null;
  received_by: string;
  created_at: string;
}

export interface FrontDeskDay {
  date: string;
  appointments: DeskAppointment[];
  payments: (Payment & { invoice_number: string | null; patient_name: string })[];
}

export interface StockItem {
  id: number;
  name: string;
  unit: string;
  reorder_level: number;
  active: number;
  quantity: number;
}

export interface StockMovement {
  id: number;
  item_name: string;
  unit: string;
  kind: string;
  change: number;
  note: string | null;
  person: string;
  created_at: string;
}

export interface StockTake {
  id: number;
  note: string | null;
  person: string;
  created_at: string;
  lines: { item_id: number; item_name: string; unit: string; expected: number; counted: number }[];
}

export interface ClinicalNote {
  id: number;
  patient_id: number;
  note_date: string;
  title: string;
  history: string | null;
  examination: string | null;
  assessment: string | null;
  plan: string | null;
  created_at: string;
}

export interface InvoiceItem {
  id?: number;
  code: string | null;
  description: string;
  quantity: number;
  unit_price: number;
}

export interface Invoice {
  id: number;
  invoice_number: string | null;
  patient_id: number;
  patient_name: string;
  issue_date: string;
  due_date: string | null;
  status: string;
  amount_paid: number;
  notes: string | null;
  items: InvoiceItem[];
  total: number;
  balance: number;
  payments?: Payment[];
}

export interface Dashboard {
  total_patients: number;
  todays_appointments: Appointment[];
  upcoming_appointments: Appointment[];
  outstanding_invoices: number;
  outstanding_amount: number;
  invoiced_this_month: number;
}

export interface AuditEntry {
  id: number;
  timestamp: string;
  username: string;
  action: string;
  entity: string;
  entity_id: number | null;
  summary: string | null;
}
