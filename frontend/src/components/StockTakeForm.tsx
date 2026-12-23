import { useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { api, useApi } from "../api";
import { fmtDateTime } from "../format";
import type { StockItem, StockTake } from "../types";
import { ErrorBox, Input, Section } from "./Fields";

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

interface Props {
  locationId: number;
  items: StockItem[];
  counts: Record<string, string>;
  setCounts: Dispatch<SetStateAction<Record<string, string>>>;
  reload: () => void;
}

/** Count the shelf, compare with what is recorded, and save the difference. */
export default function StockTakeForm({ locationId, items, counts, setCounts, reload }: Props) {
  const takes = useApi<StockTake[]>(`/stock/takes?location_id=${locationId}`);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const key = (i: StockItem) => `${locationId}:${i.id}`;
  const counted = items.filter((i) => (counts[key(i)] ?? "") !== "");
  const different = counted.filter((i) => Number(counts[key(i)]) !== i.quantity);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const skipped = items.length - counted.length;
    if (skipped > 0 && !window.confirm(`${skipped} of ${items.length} items have no count and will stay as they are. Save anyway?`)) return;
    setError(null);
    setMsg(null);
    setSaving(true);
    try {
      await api("/stock/takes", {
        method: "POST",
        body: { location_id: locationId, note, lines: counted.map((i) => ({ item_id: i.id, expected: i.quantity, counted: counts[key(i)] })) },
      });
      setCounts((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !k.startsWith(`${locationId}:`))));
      setNote("");
      setMsg(`Stock take saved: ${counted.length} counted, ${different.length} different.`);
      takes.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
      reload();
    }
  };

  return (
    <>
      <ErrorBox error={error ?? takes.error} />
      {msg && <div className="success">{msg}</div>}
      <Section title="Count the shelf">
        {items.length === 0 ? (
          <p className="muted">There is nothing to count yet. Add your items under Stock list first.</p>
        ) : (
          <form onSubmit={submit}>
            <p className="muted">Type how many are really on the shelf. Type 0 if there are none, and leave an item empty if you didn't count it.</p>
            <table>
              <thead><tr><th>Item</th><th>Unit</th><th className="right">System says</th><th className="right">Counted</th><th className="right">Difference</th></tr></thead>
              <tbody>
                {items.map((i) => {
                  const value = counts[key(i)] ?? "";
                  const diff = Number(value) - i.quantity;
                  return (
                    <tr key={i.id}>
                      <td><strong>{i.name}</strong></td>
                      <td>{i.unit}</td>
                      <td className="right">{i.quantity}</td>
                      <td className="right">
                        <input
                          className="count-input" type="number" min={0} step={1} aria-label={`Counted: ${i.name}`} value={value}
                          onChange={(e) => { const v = e.target.value; setCounts((c) => ({ ...c, [key(i)]: v })); }}
                        />
                      </td>
                      <td className={`right ${value !== "" && diff !== 0 ? "alert-text" : "muted"}`}>{value === "" ? "—" : diff === 0 ? "OK" : signed(diff)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="form-grid form-actions">
              <Input label="Note" value={note} onChange={setNote} placeholder="e.g. Month-end stock take" full />
            </div>
            <div className="actions form-actions">
              <button className="btn primary" disabled={saving || counted.length === 0}>Save stock take</button>
              <span className="muted">{counted.length} of {items.length} counted, {different.length} different</span>
            </div>
          </form>
        )}
      </Section>

      <Section title="Past stock takes">
        {takes.data?.length === 0 && <p className="muted">No stock takes at this surgery yet.</p>}
        {takes.data?.map((t) => {
          const diffs = t.lines.filter((l) => l.counted !== l.expected);
          return (
            <details key={t.id} className="past-take">
              <summary>
                <strong>{fmtDateTime(t.created_at)}</strong> by {t.person}: {t.lines.length} counted,{" "}
                <span className={diffs.length ? "alert-text" : ""}>{diffs.length} different</span>
                {t.note && <span className="muted"> · {t.note}</span>}
              </summary>
              <table>
                <thead><tr><th>Item</th><th className="right">System said</th><th className="right">Counted</th><th className="right">Difference</th></tr></thead>
                <tbody>
                  {t.lines.map((l) => (
                    <tr key={l.item_id}>
                      <td>{l.item_name}</td>
                      <td className="right">{l.expected}</td>
                      <td className="right">{l.counted}</td>
                      <td className={`right ${l.counted !== l.expected ? "alert-text" : "muted"}`}>{l.counted === l.expected ? "OK" : signed(l.counted - l.expected)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          );
        })}
      </Section>
    </>
  );
}
