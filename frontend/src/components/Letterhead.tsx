import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context";

/** Formal letterhead used on every printed document. */
export function Letterhead({ title, children }: { title: string; children?: ReactNode }) {
  const { settings: s } = useApp();
  return (
    <header className="letterhead">
      <div>
        <h1>{s.practice_name}</h1>
        {s.doctor_name && (
          <p className="lh-doctor">
            {s.doctor_name}
            {s.qualifications && <span> · {s.qualifications}</span>}
          </p>
        )}
        {s.practice_number && <p>Practice no. {s.practice_number}</p>}
      </div>
      <div className="lh-contact">
        {s.address && <p className="pre">{s.address}</p>}
        {s.phone && <p>Tel: {s.phone}</p>}
        {s.email && <p>{s.email}</p>}
      </div>
      <div className="lh-title">
        <h2>{title}</h2>
        {children}
      </div>
    </header>
  );
}

export function PrintBar() {
  const navigate = useNavigate();
  return (
    <div className="print-bar no-print">
      <button className="btn" onClick={() => navigate(-1)}>← Back</button>
      <button className="btn primary" onClick={() => window.print()}>Print / Save as PDF</button>
    </div>
  );
}
