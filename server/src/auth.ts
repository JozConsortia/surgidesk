import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { get, insert } from "./db.js";
import { HttpError } from "./util.js";

const SECRET = process.env.JWT_SECRET ?? "change-this-secret-in-production";
const TOKEN_HOURS = Number(process.env.TOKEN_HOURS ?? 12);
const ITERATIONS = 310_000;

export interface User {
  id: number;
  username: string;
  full_name: string;
  password_hash: string;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
  return `${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split("$");
  if (!saltHex || !hashHex) return false;
  const hash = pbkdf2Sync(password, Buffer.from(saltHex, "hex"), ITERATIONS, 32, "sha256");
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && timingSafeEqual(hash, expected);
}

export const createToken = (user: User) =>
  jwt.sign({ sub: String(user.id) }, SECRET, { expiresIn: TOKEN_HOURS * 3600 });

/** Express middleware: requires a valid Bearer token and puts the user on res.locals.user. */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new HttpError(401, "Not authenticated");
  try {
    const payload = jwt.verify(token, SECRET) as { sub: string };
    const user = get<User>("SELECT * FROM users WHERE id = :id", { id: Number(payload.sub) });
    if (!user) throw new Error("user gone");
    res.locals.user = user;
  } catch {
    throw new HttpError(401, "Not authenticated");
  }
  next();
}

/** Create the doctor's login on first run. Change the password after first login. */
export function seedDefaultUser() {
  if (get("SELECT id FROM users LIMIT 1")) return;
  const username = process.env.DOCTOR_USERNAME ?? "doctor";
  const password = process.env.DOCTOR_PASSWORD ?? "changeme123";
  insert("users", {
    username,
    full_name: process.env.DOCTOR_NAME ?? "Doctor",
    password_hash: hashPassword(password),
  });
  console.log(`Created first login "${username}". Change the password under Settings after signing in.`);
}
