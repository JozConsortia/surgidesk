// South African formatting throughout (e.g. 22 Dec 2026, 14:30, R 5 901,00).
const LOCALE = "en-ZA";

export const fmtDate = (value: string | null | undefined) =>
  value
    ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(LOCALE, { day: "2-digit", month: "short", year: "numeric" })
    : "—";

export const fmtDateTime = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString(LOCALE, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "—";

export const fmtTime = (value: string) =>
  new Date(value).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", hour12: false });

export const fmtMoney = (amount: number, currency = "R") =>
  `${currency} ${amount.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const label = (value: string | null | undefined) =>
  value === "eft" ? "EFT" : value ? value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "—";

export const roleLabel = (role: "doctor" | "assistant") => (role === "doctor" ? "Super Admin" : "Receptionist");

/** Local date as yyyy-mm-dd (for <input type="date">). */
export const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

/** Move a yyyy-mm-dd date by a number of days. */
export function shiftDate(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

/** Trim a backend datetime to what <input type="datetime-local"> expects. */
export const toLocalInput = (value: string | null | undefined) => (value ? value.slice(0, 16) : "");
