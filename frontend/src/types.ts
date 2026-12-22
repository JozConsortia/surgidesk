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
}

/** An appointment with what the front desk needs to know about the patient. */
export interface DeskAppointment extends Appointment {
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
