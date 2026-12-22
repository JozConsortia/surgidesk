import type { Response } from "express";
import { z, ZodError, type ZodTypeAny } from "zod";
import { insert } from "./db.js";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`);

/** Validate a request body; throws a readable 422 error listing bad fields. */
export function parse<S extends ZodTypeAny>(schema: S, body: unknown): z.infer<S> {
  try {
    return schema.parse(body);
  } catch (err) {
    if (err instanceof ZodError) {
      const msg = err.issues.map((i) => `${i.path.join(".").replace(/_/g, " ") || "body"}: ${i.message}`).join("; ");
      throw new HttpError(422, msg);
    }
    throw err;
  }
}

export function idParam(value: string | string[] | undefined): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Invalid id");
  return id;
}

export function audit(res: Response, action: string, entity: string, entityId: number | null, summary = "") {
  insert("audit_log", {
    username: res.locals.user?.username ?? "system",
    action,
    entity,
    entity_id: entityId,
    summary: summary.slice(0, 300),
  });
}

/** Local date and time as yyyy-mm-ddThh:mm:ss. */
export function nowISO(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 19);
}

/** Local date as yyyy-mm-dd. */
export function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
