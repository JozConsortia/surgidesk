import { useState, type FormEvent } from "react";
import { api, useApi } from "../api";
import { ErrorBox, Input, Loading, Section, Select } from "../components/Fields";
import StockTakeForm from "../components/StockTakeForm";
import { useApp } from "../context";
import { fmtDateTime } from "../format";
import type { Location, StockItem, StockMovement } from "../types";
import { useForm } from "../useForm";

const KINDS: Record<string, string> = {
  opening: "Opening stock",
  received: "Received",
  used: "Used",
  written_off: "Expired, damaged or lost",
  stock_take: "Stock take difference",
};

const blankItem = { name: "", unit: "", reorder_level: "", quantity: "" };
const blankMove = { kind: "received", quantity: "", note: "" };
type Tab = "list" | "take" | "history";

const isLow = (i: StockItem) => i.quantity <= i.reorder_level;

function History({ locationId }: { locationId: number }) {
  const { data, error } = useApi<StockMovement[]>(`/stock/movements?location_id=${locationId}`);
  return (
    <Section title="Stock history">
      <ErrorBox error={error} />
      {!data ? (
        !error && <Loading />
      ) : data.length === 0 ? (
        <p className="muted">Nothing recorded at this surgery yet.</p>
      ) : (
        <>
          <p className="muted small">The latest 200 changes.</p>
          <table>
            <thead><tr><th>When</th><th>Item</th><th>What happened</th><th className="right">Change</th><th>Note</th><th>By</th></tr></thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.id}>
                  <td className="nowrap">{fmtDateTime(m.created_at)}</td>
                  <td>{m.item_name}</td>
                  <td>{KINDS[m.kind] ?? m.kind}</td>
                  <td className={`right ${m.change < 0 ? "alert-text" : ""}`}>{m.change > 0 ? `+${m.change}` : m.change}</td>
                  <td className="muted">{m.note}</td>
                  <td>{m.person}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Section>
  );
}

/** What is on the shelf at each surgery, and stock taking. */
export default function Stock() {
  const { user } = useApp();
  const isDoctor = user.role === "doctor";
  const locations = useApi<Location[]>("/locations");
  const [chosen, setChosen] = useState<number | null>(null);
  const locationId = chosen ?? locations.data?.[0]?.id ?? null;
  const { data, error: loadError, reload } = useApi<StockItem[]>(locationId ? `/stock?location_id=${locationId}` : null);

  const [tab, setTab] = useState<Tab>("list");
  // Kept here so a half-finished count survives switching tabs. Keyed by surgery and item.
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [moving, setMoving] = useState<StockItem | null>(null);
  const [editing, setEditing] = useState<StockItem | null>(null);
  const move = useForm(blankMove);
  const item = useForm(blankItem);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const active = data?.filter((i) => i.active) ?? [];
  const removed = data?.filter((i) => !i.active) ?? [];
  const low = active.filter(isLow);

  const closeForms = () => {
    setMoving(null);
    setEditing(null);
    move.setForm(blankMove);
    item.setForm(blankItem);
    setError(null);
  };

  const changeLocation = (id: string) => {
    closeForms();
    setMsg(null);
    setChosen(Number(id));
  };

  const send = async (path: string, method: string, body: unknown, done: string) => {
    setError(null);
    setMsg(null);
    try {
      await api(`/stock${path}`, { method, body });
      closeForms();
      setMsg(done);
      reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const saveMove = (e: FormEvent) => {
    e.preventDefault();
    if (moving) send(`/items/${moving.id}/movements`, "POST", { ...move.form, location_id: locationId }, `${moving.name} updated.`);
  };

  const saveItem = (e: FormEvent) => {
    e.preventDefault();
    const { quantity, ...details } = item.form;
    if (editing) send(`/items/${editing.id}`, "PUT", details, `${details.name} saved.`);
    else send("/items", "POST", { ...details, quantity, location_id: locationId }, `${details.name} added.`);
  };

  const setActive = (i: StockItem, on: boolean) => {
    if (!on && !window.confirm(`Remove ${i.name} from the stock list at every surgery? Its history is kept.`)) return;
    send(`/items/${i.id}`, "PUT", { name: i.name, unit: i.unit, reorder_level: i.reorder_level, active: on }, `${i.name} ${on ? "restored" : "removed"}.`);
  };

  const tabButton = (value: Tab, text: string) => (
    <button className={tab === value ? "active" : ""} onClick={() => { setTab(value); setMsg(null); setError(null); }}>{text}</button>
  );

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Stock</h1>
          <p className="muted">What is on the shelf. Each surgery has its own stock.</p>
        </div>
        {locations.data && locations.data.length > 1 && (
          <Select
            label="Surgery"
            value={locationId}
            onChange={changeLocation}
            options={locations.data.map((l) => ({ value: l.id, label: l.active ? l.name : `${l.name} (closed)` }))}
          />
        )}
      </header>
      <div className="tabs">
        {tabButton("list", "Stock list")}
        {tabButton("take", "Stock take")}
        {tabButton("history", "History")}
      </div>
      <ErrorBox error={error ?? loadError ?? locations.error} />
      {msg && <div className="success">{msg}</div>}

      {locationId === null || !data ? (
        !(loadError ?? locations.error) && <Loading />
      ) : tab === "history" ? (
        <History key={locationId} locationId={locationId} />
      ) : tab === "take" ? (
        <StockTakeForm key={locationId} locationId={locationId} items={active} counts={counts} setCounts={setCounts} reload={reload} />
      ) : (
        <>
          <div className="stats">
            <div className="stat"><span>Items</span><strong>{active.length}</strong></div>
            <div className={`stat ${low.length ? "warn" : ""}`}><span>To reorder</span><strong>{low.length}</strong></div>
          </div>

          {moving && (
            <Section title={`${moving.name}: stock in or out`}>
              <form onSubmit={saveMove}>
                <div className="form-grid">
                  <Select label="What happened" value={move.form.kind} onChange={move.set("kind")} options={["received", "used", "written_off"].map((k) => ({ value: k, label: KINDS[k] }))} />
                  <Input label={`How many (${moving.unit})`} type="number" value={move.form.quantity} onChange={move.set("quantity")} required />
                  <Input label="Note" value={move.form.note} onChange={move.set("note")} placeholder="Supplier, invoice number or reason" />
                </div>
                <div className="actions form-actions">
                  <button className="btn primary">Save</button>
                  <button type="button" className="btn" onClick={closeForms}>Cancel</button>
                </div>
              </form>
            </Section>
          )}

          <Section title="Stock list">
            {active.length === 0 ? (
              <p className="muted">No stock items yet. Add the first one below.</p>
            ) : (
              <table>
                <thead><tr><th>Item</th><th className="right">In stock</th><th>Unit</th><th className="right">Reorder at</th><th /><th /></tr></thead>
                <tbody>
                  {active.map((i) => (
                    <tr key={i.id}>
                      <td><strong>{i.name}</strong></td>
                      <td className="right"><strong>{i.quantity}</strong></td>
                      <td>{i.unit}</td>
                      <td className="right">{i.reorder_level}</td>
                      <td>{isLow(i) && <span className="badge badge-problem">{i.quantity === 0 ? "Out of stock" : "Reorder"}</span>}</td>
                      <td>
                        <div className="actions row-actions">
                          <button className="btn small" onClick={() => { closeForms(); setMsg(null); setMoving(i); window.scrollTo(0, 0); }}>In / out</button>
                          <button className="btn small" onClick={() => { closeForms(); setMsg(null); setEditing(i); item.setForm({ name: i.name, unit: i.unit, reorder_level: i.reorder_level }); }}>Edit</button>
                          {isDoctor && <button className="btn small danger-outline" onClick={() => setActive(i, false)}>Remove</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section title={editing ? `Edit ${editing.name}` : "Add a stock item"}>
            <form onSubmit={saveItem}>
              <div className="form-grid">
                <Input label="Item" value={item.form.name} onChange={item.set("name")} required placeholder="e.g. Gloves, medium" />
                <Input label="Counted in" value={item.form.unit} onChange={item.set("unit")} placeholder="e.g. box, bottle, each" />
                {!editing && <Input label="How many are there now" type="number" value={item.form.quantity} onChange={item.set("quantity")} />}
                <Input label="Reorder when down to" type="number" value={item.form.reorder_level} onChange={item.set("reorder_level")} />
              </div>
              <div className="actions form-actions">
                <button className="btn primary">{editing ? "Save item" : "Add item"}</button>
                {editing && <button type="button" className="btn" onClick={closeForms}>Cancel</button>}
              </div>
            </form>
          </Section>

          {isDoctor && removed.length > 0 && (
            <Section title="Removed items">
              <table>
                <tbody>
                  {removed.map((i) => (
                    <tr key={i.id}>
                      <td>{i.name}</td>
                      <td className="muted">{i.quantity} {i.unit}</td>
                      <td className="right"><button className="btn small" onClick={() => setActive(i, true)}>Restore</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          )}
        </>
      )}
    </>
  );
}
