import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { Badge, ErrorBox, Input, Section, Select, TextArea, opts } from "../components/Fields";
import PatientSelect from "../components/PatientSelect";
import Payments from "../components/Payments";
import { useApp, useIsDoctor } from "../context";
import { fmtMoney, todayISO } from "../format";
import type { Invoice, InvoiceItem, Payment } from "../types";
import { toForm, useForm } from "../useForm";

const blankItem = (): InvoiceItem => ({ code: "", description: "", quantity: 1, unit_price: 0 });

export default function InvoiceForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { settings } = useApp();
  const isDoctor = useIsDoctor();
  const { form, setForm, set } = useForm({
    patient_id: params.get("patient_id") ?? "",
    issue_date: todayISO(),
    due_date: "",
    status: "draft",
    amount_paid: 0,
    notes: "",
  });
  const [items, setItems] = useState<InvoiceItem[]>([blankItem()]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load an existing invoice
  useEffect(() => {
    if (!id) return;
    api<Invoice>(`/invoices/${id}`)
      .then((inv) => {
        const { items: loaded, payments: received, ...rest } = inv;
        setForm(toForm(rest));
        setItems(loaded.map((i) => ({ ...i, code: i.code ?? "" })));
        setPayments(received ?? []);
        setLocked(inv.status !== "draft");
      })
      .catch((e) => setError(e.message));
  }, [id, setForm]);

  const total = items.reduce((sum, i) => sum + Number(i.quantity || 0) * Number(i.unit_price || 0), 0);
  const balance = total - Number(form.amount_paid || 0);

  const setItem = (index: number, key: keyof InvoiceItem, value: string) =>
    setItems((list) => list.map((it, i) => (i === index ? { ...it, [key]: value } : it)));

  const save = async (statusOverride?: string) => {
    setError(null);
    try {
      const body = {
        ...form,
        status: statusOverride ?? form.status,
        items: items.filter((i) => String(i.description).trim() !== ""),
      };
      const inv = await api<Invoice>(id ? `/invoices/${id}` : "/invoices", { method: id ? "PUT" : "POST", body });
      if (statusOverride === "issued") navigate(`/invoices/${inv.id}/print`);
      else navigate(`/invoices/${inv.id}`, { replace: true });
      if (id) {
        setForm((f) => ({ ...f, status: inv.status }));
        setLocked(inv.status !== "draft");
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Update only what a payment changes, so unsaved edits elsewhere on the form survive.
  const paymentsChanged = (inv: Invoice) => {
    setPayments(inv.payments ?? []);
    setForm((f) => ({ ...f, status: inv.status, amount_paid: inv.amount_paid }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save();
  };

  const remove = async () => {
    if (!confirm("Delete this draft invoice?")) return;
    try {
      await api(`/invoices/${id}`, { method: "DELETE" });
      navigate("/invoices");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <>
    <form onSubmit={submit}>
      <header className="page-head">
        <div>
          <h1>{id ? `Invoice ${form.invoice_number ?? ""}` : "New invoice"}</h1>
          {id && <Badge value={form.status} />}
        </div>
        <div className="actions">
          {id && <Link className="btn" to={`/invoices/${id}/print`}>Print</Link>}
          {id && form.status === "draft" && <button type="button" className="btn danger-outline" onClick={remove}>Delete</button>}
          {form.status === "draft" && <button type="button" className="btn" onClick={() => save("issued")}>Save & issue</button>}
          <button className="btn primary">Save</button>
        </div>
      </header>
      <ErrorBox error={error} />
      {locked && <div className="info">This invoice has been issued, so its line items are locked. {isDoctor ? "You can still record payments or change its status." : "You can still record payments. Ask the doctor if it needs to be cancelled."}</div>}

      <Section title="Invoice details">
        <div className="form-grid">
          <PatientSelect value={form.patient_id} onChange={set("patient_id")} disabled={locked} />
          <Input label="Issue date" type="date" value={form.issue_date} onChange={set("issue_date")} required />
          <Input label="Due date" type="date" value={form.due_date} onChange={set("due_date")} />
          {isDoctor && <Select label="Status" value={form.status} onChange={set("status")} options={opts(["draft", "issued", "paid", "cancelled"])} />}
        </div>
      </Section>

      <Section title="Line items">
        <table className="items">
          <thead>
            <tr><th style={{ width: 110 }}>Code</th><th>Description</th><th style={{ width: 80 }}>Qty</th><th style={{ width: 130 }}>Unit price</th><th className="right" style={{ width: 130 }}>Amount</th><th style={{ width: 40 }} /></tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td><input value={it.code ?? ""} disabled={locked} onChange={(e) => setItem(i, "code", e.target.value)} placeholder="Tariff" /></td>
                <td><input value={it.description} disabled={locked} onChange={(e) => setItem(i, "description", e.target.value)} placeholder="Service / procedure" /></td>
                <td><input type="number" step="any" value={it.quantity} disabled={locked} onChange={(e) => setItem(i, "quantity", e.target.value)} /></td>
                <td><input type="number" step="any" value={it.unit_price} disabled={locked} onChange={(e) => setItem(i, "unit_price", e.target.value)} /></td>
                <td className="right">{fmtMoney(Number(it.quantity || 0) * Number(it.unit_price || 0), settings.currency)}</td>
                <td>{!locked && <button type="button" className="link danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={4} className="right">Total</td><td className="right"><strong>{fmtMoney(total, settings.currency)}</strong></td><td /></tr>
            <tr><td colSpan={4} className="right">Paid</td><td className="right">{fmtMoney(Number(form.amount_paid || 0), settings.currency)}</td><td /></tr>
            <tr><td colSpan={4} className="right">Balance due</td><td className="right"><strong>{fmtMoney(balance, settings.currency)}</strong></td><td /></tr>
          </tfoot>
        </table>
        {!locked && <button type="button" className="btn" onClick={() => setItems([...items, blankItem()])}>+ Add line</button>}
      </Section>

      <Section title="Notes">
        <TextArea label="Notes shown on invoice" value={form.notes} onChange={set("notes")} rows={2} />
      </Section>
    </form>
    {id && locked && (
      <Payments invoiceId={id} canPay={form.status === "issued"} balance={balance} payments={payments} onChange={paymentsChanged} />
    )}
    </>
  );
}
