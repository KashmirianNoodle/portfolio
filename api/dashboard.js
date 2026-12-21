// GET /api/dashboard: visitor rows for the admin dashboard.
// Needs `Authorization: Bearer <DASHBOARD_KEY>`; the key lives only in server env vars.
import { timingSafeEqual, createHash } from "node:crypto";
import { clientIp } from "./_guard.js";
import { sb, supabaseReady } from "./_supabase.js";

// Brute-force brake: 8 wrong keys per IP per 15 minutes (per instance).
const fails = new Map();
const blocked = (ip) => {
  const e = fails.get(ip);
  return e && e.exp > Date.now() && e.n >= 8;
};
const fail = (ip) => {
  const now = Date.now();
  const e = fails.get(ip);
  fails.set(ip, e && e.exp > now ? { n: e.n + 1, exp: e.exp } : { n: 1, exp: now + 15 * 60_000 });
};

const digest = (s) => createHash("sha256").update(String(s)).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const json = (res, status, data) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (req.method !== "GET") return json(res, 405, { error: "method" });

  const expected = process.env.DASHBOARD_KEY;
  if (!expected || expected.length < 12 || !supabaseReady()) return json(res, 503, { error: "Dashboard is not configured." });

  const ip = clientIp(req);
  if (blocked(ip)) return json(res, 429, { error: "Too many attempts. Try again in 15 minutes." });

  const given = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!given || !timingSafeEqual(digest(given), digest(expected))) {
    fail(ip);
    await sleep(800);
    return json(res, 401, { error: "Wrong key." });
  }

  const r = await sb("visitors?select=*&order=last_seen.desc&limit=5000");
  if (!r.ok) return json(res, 502, { error: "Could not load visitors." });
  return json(res, 200, { visitors: await r.json(), now: new Date().toISOString() });
}
