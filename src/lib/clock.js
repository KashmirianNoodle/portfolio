import { useEffect, useState } from "react";

/** Re-renders every `ms` and returns the current time. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(iv);
  }, [ms]);
  return now;
}

export function timeIn(tz, now = Date.now(), opts = {}) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, ...opts }).format(now);
}

export function hourIn(tz, now = Date.now()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(now)) % 24;
}

/** "4y 3m 12d 05:22:11" since an ISO date. */
export function uptime(sinceIso, now = Date.now()) {
  const start = new Date(sinceIso);
  const end = new Date(now);
  let y = end.getFullYear() - start.getFullYear();
  let m = end.getMonth() - start.getMonth();
  let d = end.getDate() - start.getDate();
  if (d < 0) {
    m -= 1;
    d += new Date(end.getFullYear(), end.getMonth(), 0).getDate();
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  const pad = (n) => String(n).padStart(2, "0");
  return `${y}y ${m}m ${d}d ${pad(end.getHours())}:${pad(end.getMinutes())}:${pad(end.getSeconds())}`;
}

export function monthsBetween(startYm, endYm) {
  const [sy, sm] = startYm.split("-").map(Number);
  const end = endYm ? endYm.split("-").map(Number) : [new Date().getFullYear(), new Date().getMonth() + 1];
  return (end[0] - sy) * 12 + (end[1] - sm) + 1;
}

export function relTime(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 60) return `${d}d ago`;
  return `${Math.round(d / 30)}mo ago`;
}

export function fmtMonth(ym) {
  if (!ym) return "now";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-GB", { month: "short", year: "numeric" });
}
