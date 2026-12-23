import { Router } from "express";
import { createToken, hashPassword, requireAuth, verifyPassword, type User } from "../auth.js";
import { get, update } from "../db.js";
import { changePasswordSchema, loginSchema } from "../schemas.js";
import { audit, HttpError, parse } from "../util.js";

export const authRouter = Router();

authRouter.post("/login", (req, res) => {
  const { username, password } = parse(loginSchema, req.body);
  const user = get<User>("SELECT * FROM users WHERE username = :username", { username });
  // Attribute sign-in attempts to the login being used, so the doctor can see them.
  res.locals.user = user;
  if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
    if (user) audit(res, "login_failed", "session", null, user.active ? "Wrong password" : "This login is disabled");
    throw new HttpError(401, "Incorrect username or password");
  }
  audit(res, "login", "session", null);
  res.json({ access_token: createToken(user), token_type: "bearer" });
});

authRouter.get("/me", requireAuth, (_req, res) => {
  const { id, username, full_name, role } = res.locals.user as User;
  res.json({ id, username, full_name, role });
});

authRouter.post("/change-password", requireAuth, (req, res) => {
  const data = parse(changePasswordSchema, req.body);
  const user = res.locals.user as User;
  if (!verifyPassword(data.current_password, user.password_hash)) {
    throw new HttpError(400, "Current password is incorrect");
  }
  update("users", user.id, { password_hash: hashPassword(data.new_password) });
  audit(res, "update", "password", user.id, "Password changed");
  res.status(204).end();
});
