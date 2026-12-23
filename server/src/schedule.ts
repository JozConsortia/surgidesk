import type { Response } from "express";
import { isDoctor } from "./auth.js";
import { all, get, type Row } from "./db.js";
import { HttpError } from "./util.js";

// The practice has one doctor, so there is one diary: a booking at any surgery blocks that time at all of them.

const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

/** SQL for when an appointment (alias a) ends, in the same format as start_time. */
export const APPOINTMENT_END = "strftime('%Y-%m-%dT%H:%M:%S', a.start_time, '+' || a.duration_minutes || ' minutes')";

export interface Slot {
  start_time: string;
  duration_minutes: number;
  location_id: number;
}

const time = (value: string) => value.slice(11, 16);

function addMinutes(value: string, minutes: number): string {
  const d = new Date(value);
  d.setMinutes(d.getMinutes() + minutes - d.getTimezoneOffset());
  return d.toISOString().slice(0, 19);
}

/** Why the doctor can't take this slot, or null if it is free. */
export function findConflict(slot: Slot, ignoreAppointmentId = 0): string | null {
  const end = addMinutes(slot.start_time, slot.duration_minutes);

  const block = get("SELECT * FROM unavailability WHERE start_time < :end AND end_time > :start ORDER BY start_time LIMIT 1", {
    start: slot.start_time,
    end,
  });
  if (block) return "The doctor is not available at this time.";

  const location = get<{ name: string; days: string }>("SELECT * FROM locations WHERE id = :id", { id: slot.location_id });
  const weekday = new Date(slot.start_time).getDay();
  if (location?.days && !location.days.includes(String(weekday))) {
    return `The doctor is not at ${location.name} on ${DAYS[weekday]}.`;
  }

  const travel = get<{ travel_minutes: number }>("SELECT travel_minutes FROM practice_settings WHERE id = 1")?.travel_minutes ?? 0;
  const nearby = all<{ start_time: string; end_time: string; location_id: number; location_name: string }>(
    `SELECT a.start_time, ${APPOINTMENT_END} AS end_time, a.location_id, l.name AS location_name
     FROM appointments a JOIN locations l ON l.id = a.location_id
     WHERE a.id <> :id AND a.status IN ('booked', 'arrived', 'completed')
       AND a.start_time < :to AND ${APPOINTMENT_END} > :from
     ORDER BY a.start_time`,
    { id: ignoreAppointmentId, from: addMinutes(slot.start_time, -travel), to: addMinutes(end, travel) },
  );
  for (const other of nearby) {
    const when = `${time(other.start_time)}–${time(other.end_time)} at ${other.location_name}`;
    if (other.start_time < end && other.end_time > slot.start_time) return `The doctor already has an appointment ${when}.`;
    if (other.location_id !== slot.location_id) {
      return `The doctor has an appointment ${when} and needs ${travel} minutes to travel between surgeries.`;
    }
  }
  return null;
}

/** Refuse a clashing slot. Only the doctor may override. Returns a note for the audit trail. */
export function checkSlot(res: Response, slot: Slot, override: boolean, ignoreAppointmentId = 0): string {
  const conflict = findConflict(slot, ignoreAppointmentId);
  if (!conflict) return "";
  if (override && isDoctor(res)) return " (conflict overridden by the doctor)";
  throw new HttpError(409, conflict);
}

export const slotOf = (row: Row): Slot => ({
  start_time: String(row.start_time),
  duration_minutes: Number(row.duration_minutes),
  location_id: Number(row.location_id),
});
