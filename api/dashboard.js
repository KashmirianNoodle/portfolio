// GET  /api/dashboard: visitor rows and contact messages for the admin dashboard.
// POST /api/dashboard { read: <message id> }: marks a message as read.
// Needs `Authorization: Bearer <DASHBOARD_KEY>`; the key lives only in server env vars.
import { timingSafeEqual, createHash } from "node:crypto";
import { clientIp, readJson } from "./_guard.js";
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
  if (req.method !== "GET" && req.method !== "POST") return json(res, 405, { error: "method" });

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

  if (req.method === "POST") {
    let body;
    try {
      body = await readJson(req);
    } catch {
      return json(res, 400, { error: "Bad request." });
    }
    const id = Number(body.read);
    if (!Number.isSafeInteger(id) || id < 1) return json(res, 400, { error: "Bad id." });
    const u = await sb(`messages?id=eq.${id}&read_at=is.null`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ read_at: new Date().toISOString() }),
    });
    return json(res, u.ok ? 200 : 502, { ok: u.ok });
  }

  const [r, m] = await Promise.all([
    sb("visitors?select=*&order=last_seen.desc&limit=5000"),
    sb("messages?select=id,created_at,name,email,topic,body,country,emailed,read_at&order=created_at.desc&limit=500"),
  ]);
  if (!r.ok) return json(res, 502, { error: "Could not load visitors." });
  // messages is null until supabase/messages.sql has been run.
  const messages = m.ok ? await m.json() : null;
  return json(res, 200, { visitors: await r.json(), messages, now: new Date().toISOString() });
}
