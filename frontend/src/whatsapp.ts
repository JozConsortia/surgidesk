import { fmtTime } from "./format";

/** International digits for wa.me, or null if this isn't a usable number. Local numbers are South African. */
function waNumber(phone: string | null): string | null {
  const raw = (phone ?? "").replace(/[^\d+]/g, "");
  if (raw.startsWith("+")) return /^\+[1-9]\d{7,14}$/.test(raw) ? raw.slice(1) : null;
  const digits = raw.replace(/^0/, "27");
  return /^27[1-8]\d{8}$/.test(digits) ? digits : null;
}

/** Link that opens WhatsApp with the message typed in; the user still presses send. */
export function waLink(phone: string | null, message: string): string | null {
  const number = waNumber(phone);
  return number && `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export const longDate = (value: string) =>
  new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long" });

// Messages never include the reason for the visit: someone else may see the patient's phone.
export const UNAVAILABLE_MESSAGE =
  "Good day {name}, this is {practice}. The doctor is not available on {date}, so your {time} appointment cannot go ahead. We are sorry for the inconvenience. Please reply or call us to choose a new date.";

export const REMINDER_MESSAGE =
  "Good day {name}, this is {practice}. Your appointment is on {date} at {time}, at {surgery}. Please reply to confirm, or call us to change it.";

export function fillMessage(
  template: string,
  a: { first_name: string; start_time: string; location_name: string; location_address?: string | null },
  practice: string,
): string {
  const values: Record<string, string> = {
    name: a.first_name,
    practice,
    date: longDate(a.start_time),
    time: fmtTime(a.start_time),
    surgery: a.location_address ? `${a.location_name}, ${a.location_address.replace(/\s*\n\s*/g, ", ")}` : a.location_name,
  };
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
