import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../api";
import type { Unavailability } from "../types";

const REFRESH_MS = 30_000;

/** Warns when patients booked while the doctor is away still have to be told. */
export default function AwayBanner() {
  const { data, reload } = useApi<Unavailability[]>("/unavailability");
  useEffect(() => {
    const t = setInterval(reload, REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  // One patient can fall under two overlapping periods, so count each appointment once.
  const waiting = new Set(data?.flatMap((u) => u.appointments.filter((a) => a.notice_status !== "notified").map((a) => a.id)));
  if (waiting.size === 0) return null;
  return (
    <div className="away-banner">
      The doctor is unavailable and {waiting.size === 1 ? "1 booked patient has" : `${waiting.size} booked patients have`} not been told yet.{" "}
      <Link to="/unavailable">Notify patients</Link>
    </div>
  );
}
