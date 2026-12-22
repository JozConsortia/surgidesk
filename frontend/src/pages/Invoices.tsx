import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApi } from "../api";
import { Badge, ErrorBox, Loading } from "../components/Fields";
import { useApp } from "../context";
import { fmtDate, fmtMoney, label } from "../format";
import type { Invoice } from "../types";

const FILTERS = ["", "draft", "issued", "paid", "cancelled"];

export default function Invoices() {
  const navigate = useNavigate();
  const { settings } = useApp();
  const [status, setStatus] = useState("");
  const { data, error, loading } = useApi<Invoice[]>(`/invoices${status ? `?status=${status}` : ""}`);

  const outstanding = (data ?? []).filter((i) => i.status === "issued").reduce((sum, i) => sum + i.balance, 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Billing</h1>
          <p className="muted">Outstanding in this view: {fmtMoney(outstanding, settings.currency)}</p>
        </div>
        <Link className="btn primary" to="/invoices/new">+ New invoice</Link>
      </header>
      <div className="tabs">
        {FILTERS.map((f) => (
          <button key={f} className={status === f ? "active" : ""} onClick={() => setStatus(f)}>
            {f ? label(f) : "All"}
          </button>
        ))}
      </div>
      <ErrorBox error={error} />
      {loading && !data ? (
        <Loading />
      ) : (
        <div className="card">
          <table className="hover">
            <thead>
              <tr><th>Number</th><th>Date</th><th>Patient</th><th className="right">Total</th><th className="right">Paid</th><th className="right">Balance</th><th>Status</th></tr>
            </thead>
            <tbody>
              {data?.map((i) => (
                <tr key={i.id} onClick={() => navigate(`/invoices/${i.id}`)}>
                  <td className="mono">{i.invoice_number}</td>
                  <td>{fmtDate(i.issue_date)}</td>
                  <td>{i.patient_name}</td>
                  <td className="right">{fmtMoney(i.total, settings.currency)}</td>
                  <td className="right">{fmtMoney(i.amount_paid, settings.currency)}</td>
                  <td className="right">{fmtMoney(i.balance, settings.currency)}</td>
                  <td><Badge value={i.status} /></td>
                </tr>
              ))}
              {data?.length === 0 && <tr><td colSpan={7} className="muted">No invoices.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
