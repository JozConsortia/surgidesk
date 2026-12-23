import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { requireAuth, requireDoctor, seedDefaultUser } from "./auth.js";
import { appointmentsRouter } from "./routes/appointments.js";
import { authRouter } from "./routes/auth.js";
import { frontdeskRouter } from "./routes/frontdesk.js";
import { invoicesRouter } from "./routes/invoices.js";
import { locationsRouter } from "./routes/locations.js";
import { miscRouter } from "./routes/misc.js";
import { notesRouter } from "./routes/notes.js";
import { patientsRouter } from "./routes/patients.js";
import { staffRouter } from "./routes/staff.js";
import { stockRouter } from "./routes/stock.js";
import { unavailabilityRouter } from "./routes/unavailability.js";
import { HttpError } from "./util.js";

seedDefaultUser();

const app = express();
app.use(cors({ origin: (process.env.CORS_ORIGINS ?? "http://localhost:5173").split(",") }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/patients", requireAuth, patientsRouter);
app.use("/api/appointments", requireAuth, appointmentsRouter);
app.use("/api/notes", requireAuth, requireDoctor, notesRouter);
app.use("/api/staff", requireAuth, requireDoctor, staffRouter);
app.use("/api/locations", requireAuth, locationsRouter);
app.use("/api/unavailability", requireAuth, unavailabilityRouter);
app.use("/api/stock", requireAuth, stockRouter);
app.use("/api/frontdesk", requireAuth, frontdeskRouter);
app.use("/api/invoices", requireAuth, invoicesRouter);
app.use("/api", requireAuth, miscRouter);

app.use("/api", (_req, _res, next) => next(new HttpError(404, "Not found")));

// Errors are returned as { detail: "message" }, which the frontend shows to the user.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ detail: err.message });
    return;
  }
  if (err instanceof SyntaxError) {
    res.status(400).json({ detail: "Invalid JSON body" });
    return;
  }
  console.error(err);
  res.status(500).json({ detail: "Something went wrong on the server" });
});

const port = Number(process.env.PORT ?? 8000);
app.listen(port, () => console.log(`SurgiDesk API listening on http://localhost:${port}`));
