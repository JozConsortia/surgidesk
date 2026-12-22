import { useParams } from "react-router-dom";
import { useApi } from "../api";
import { ErrorBox, Loading } from "../components/Fields";
import { Letterhead, PrintBar } from "../components/Letterhead";
import { useApp } from "../context";
import { fmtDate, fmtMoney } from "../format";
import type { Invoice, Patient } from "../types";

export default function InvoicePrint() {
  const { id } = useParams();
  const { settings } = useApp();
  const invoice = useApi<Invoice>(`/invoices/${id}`);
  const patient = useApi<Patient>(invoice.data ? `/patients/${invoice.data.patient_id}` : null);
  const inv = invoice.data;
  const p = patient.data;

  if (invoice.error || patient.error) return <ErrorBox error={invoice.error ?? patient.error} />;
  if (!inv || !p) return <Loading />;
  const money = (n: number) => fmtMoney(n, settings.currency);
  const title = inv.status === "draft" ? "DRAFT INVOICE" : inv.status === "cancelled" ? "CANCELLED INVOICE" : "TAX INVOICE";

  return (
    <>
      <PrintBar />
      <div className="paper">
        <Letterhead title={title}>
          <p><b>No.</b> {inv.invoice_number}</p>
          <p><b>Date:</b> {fmtDate(inv.issue_date)}</p>
          {inv.due_date && <p><b>Due:</b> {fmtDate(inv.due_date)}</p>}
        </Letterhead>

        <div className="bill-to">
          <h3>Bill to</h3>
          <p><strong>{p.full_name}</strong> ({p.file_number})</p>
          {p.address && <p className="pre">{p.address}</p>}
          {p.medical_aid_name && <p>Medical aid: {p.medical_aid_name} · Member no. {p.medical_aid_number ?? "—"}</p>}
          {p.id_number && <p>ID: {p.id_number}</p>}
        </div>

        <table className="info-table invoice-lines">
          <thead>
            <tr><th>Code</th><th>Description</th><th className="right">Qty</th><th className="right">Unit price</th><th className="right">Amount</th></tr>
          </thead>
          <tbody>
            {inv.items.map((it) => (
              <tr key={it.id}>
                <td>{it.code ?? ""}</td>
                <td>{it.description}</td>
                <td className="right">{it.quantity}</td>
                <td className="right">{money(it.unit_price)}</td>
                <td className="right">{money(it.quantity * it.unit_price)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={4} className="right">Total</td><td className="right"><strong>{money(inv.total)}</strong></td></tr>
            <tr><td colSpan={4} className="right">Paid</td><td className="right">{money(inv.amount_paid)}</td></tr>
            <tr className="grand"><td colSpan={4} className="right">Balance due</td><td className="right">{money(inv.balance)}</td></tr>
          </tfoot>
        </table>

        {inv.notes && <p className="pre">{inv.notes}</p>}
        {settings.banking_details && (
          <div className="boxed">
            <h3>Banking details</h3>
            <p className="pre">{settings.banking_details}</p>
            <p>Please use <b>{inv.invoice_number}</b> as the payment reference.</p>
          </div>
        )}
        {settings.invoice_footer && <p className="muted small pre">{settings.invoice_footer}</p>}
      </div>
    </>
  );
}
