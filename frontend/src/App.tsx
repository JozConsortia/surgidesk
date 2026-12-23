import { useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { api, getToken, setToken } from "./api";
import { AppContext } from "./context";
import Layout from "./components/Layout";
import type { PracticeSettings, User } from "./types";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Reception from "./pages/Reception";
import Receptionists from "./pages/Receptionists";
import Patients from "./pages/Patients";
import PatientForm from "./pages/PatientForm";
import PatientDetail from "./pages/PatientDetail";
import NoteForm from "./pages/NoteForm";
import Appointments from "./pages/Appointments";
import AppointmentForm from "./pages/AppointmentForm";
import Invoices from "./pages/Invoices";
import InvoiceForm from "./pages/InvoiceForm";
import InvoicePrint from "./pages/InvoicePrint";
import Unavailable from "./pages/Unavailable";
import Stock from "./pages/Stock";
import Settings from "./pages/Settings";

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<PracticeSettings | null>(null);
  const [checking, setChecking] = useState(true);

  const loadSession = useCallback(async () => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    try {
      const [u, s] = await Promise.all([api<User>("/auth/me"), api<PracticeSettings>("/settings")]);
      setUser(u);
      setSettings(s);
    } catch {
      setToken(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const logout = () => {
    setToken(null);
    setUser(null);
    navigate("/login");
  };

  const refreshSettings = () => api<PracticeSettings>("/settings").then(setSettings);

  if (checking) return <p className="muted center">Loading…</p>;

  if (!user || !settings) {
    return (
      <Routes>
        <Route path="/login" element={<Login onLogin={loadSession} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const isDoctor = user.role === "doctor";

  return (
    <AppContext.Provider value={{ user, settings, refreshSettings, logout }}>
      <Routes>
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route element={<Layout />}>
          <Route index element={isDoctor ? <Dashboard /> : <Navigate to="/receptionist" replace />} />
          <Route path="receptionist" element={<Reception />} />
          <Route path="patients" element={<Patients />} />
          <Route path="patients/new" element={<PatientForm />} />
          <Route path="patients/:id" element={<PatientDetail />} />
          <Route path="patients/:id/edit" element={<PatientForm />} />
          {isDoctor && <Route path="patients/:patientId/notes/new" element={<NoteForm />} />}
          {isDoctor && <Route path="notes/:noteId" element={<NoteForm />} />}
          <Route path="appointments" element={<Appointments />} />
          <Route path="appointments/new" element={<AppointmentForm />} />
          <Route path="appointments/:id" element={<AppointmentForm />} />
          <Route path="unavailable" element={<Unavailable />} />
          <Route path="stock" element={<Stock />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="invoices/new" element={<InvoiceForm />} />
          <Route path="invoices/:id" element={<InvoiceForm />} />
          <Route path="invoices/:id/print" element={<InvoicePrint />} />
          {isDoctor && <Route path="monitor" element={<Receptionists />} />}
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AppContext.Provider>
  );
}
