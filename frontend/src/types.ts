export interface User {
  id: number;
  username: string;
  full_name: string;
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
  allergies: string | null;
  chronic_conditions: string | null;
  current_medications: string | null;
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
