import { useState, type FormEvent } from "react";
import { api } from "../api";
import { useApp, useIsDoctor } from "../context";
import { fmtDate, fmtMoney, label } from "../format";
import type { Invoice, Payment } from "../types";
import { useForm } from "../useForm";
import { ErrorBox, Input, Section, Select } from "./Fields";

const METHODS = ["cash", "card", "eft", "medical_aid"].map((m) => ({ value: m, label: label(m) }));

export default function Payments({
  invoiceId,
  canPay,
  balance,
  payments,
  onChange,
}: {
  invoiceId: string;
  canPay: boolean;
  balance: number;
  payments: Payment[];
  onChange: (invoice: Invoice) => void;
}) {
  const { settings } = useApp();
  const isDoctor = useIsDoctor();
  const { form, setForm, set } = useForm({ amount: "", method: "card", reference: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (path: string, method: string, body?: unknown) => {
    setBusy(true);
    setError(null);
    try {
      onChange(await api<Invoice>(`/invoices/${invoiceId}/payments${path}`, { method, body }));
      setForm({ amount: "", method: "card", reference: "" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send("", "POST", form);
  };

  const remove = (p: Payment) => {
    if (confirm(`Remove this payment of ${fmtMoney(p.amount, settings.currency)}?`)) send(`/${p.id}`, "DELETE");
  };

  return (
    <Section title="Payments received">
      <ErrorBox error={error} />
      {canPay && balance > 0 && (
        <form className="pay-form" onSubmit={submit}>
          <Input label={`Amount (${settings.currency})`} type="number" value={form.amount} onChange={set("amount")} placeholder={balance.toFixed(2)} required />
          <Select label="Method" value={form.method} onChange={set("method")} options={METHODS} />
          <Input label="Reference" value={form.reference} onChange={set("reference")} placeholder="Slip or claim no." />
          <button className="btn primary" disabled={busy}>Record payment</button>
        </form>
      )}
      {payments.length === 0 ? (
        <p className="muted">No payments yet.</p>
      ) : (
        <table>
          <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Received by</th><th className="right">Amount</th>{isDoctor && <th />}</tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{fmtDate(p.paid_on)}</td>
                <td>{label(p.method)}</td>
                <td>{p.reference ?? "—"}</td>
                <td>{p.received_by}</td>
                <td className="right">{fmtMoney(p.amount, settings.currency)}</td>
                {isDoctor && <td className="right"><button className="link danger" disabled={busy} onClick={() => remove(p)}>Remove</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}
