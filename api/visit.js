// POST /api/visit: records a page visit in the `visitors` table.
//
// The browser no longer writes to Supabase itself: this function does, with the
// secret key, so the table can be closed to the public key. Location comes from
// Vercel's own request headers (no third-party lookup an ad blocker can stop),
// and device details from the User-Agent header rather than what the page claims.
//
// Bots are recorded too, labelled with is_bot / bot (supabase/visitors_bots.sql),
// so the dashboard can keep them out of the human numbers.
//
// Body: { kind: "hello" | "beat", visitor_id, page, referrer?, screen?, automated? }
import { clientIp, sameSite, readJson, isBot } from "./_guard.js";
import { sb, supabaseReady } from "./_supabase.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOT_UA = /[a-z-]*(bot|crawl|spider|slurp|headless\w*|lighthouse|preview|vercel|monitor|curl|wget|python|node-fetch|axios)[a-z-]*/i;

// Names the bot from its User-Agent ("Googlebot", "HeadlessChrome", …), or null for a normal browser.
function uaBot(ua) {
  if (!ua) return "no user agent";
  const m = ua.match(BOT_UA);
  return m ? m[0].slice(0, 60) : null;
}

const clip = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

function deviceInfo(ua) {
  const device = /tablet|ipad/i.test(ua) ? "Tablet" : /mobile|android|iphone/i.test(ua) ? "Mobile" : "Desktop";
  let browser = "Unknown";
  if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  else if (/edg/i.test(ua)) browser = "Edge";
  else if (/opr|opera/i.test(ua)) browser = "Opera";
  else if (/chrome|crios/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua)) browser = "Safari";
  let os = "Unknown";
  if (/windows/i.test(ua)) os = "Windows";
  else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/cros/i.test(ua)) os = "ChromeOS";
  else if (/mac os/i.test(ua)) os = "macOS";
  else if (/linux/i.test(ua)) os = "Linux";
  return { device, browser, os };
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
function geo(req) {
  const h = (k) => {
    const v = req.headers[k];
    if (!v) return null;
    try { return decodeURIComponent(String(v)); } catch { return String(v); }
  };
  const code = h("x-vercel-ip-country");
  let country = "Unknown";
  try { if (code) country = regionNames.of(code) || code; } catch { country = code; }
  return {
    country,
    city: h("x-vercel-ip-city") || "Unknown",
    region: h("x-vercel-ip-country-region") || "Unknown",
    timezone: h("x-vercel-ip-timezone") || "Unknown",
  };
}

// Light per-instance throttle so one client can't flood the table.
const hits = new Map();
function throttled(ip) {
  const now = Date.now();
  const e = hits.get(ip);
  const next = e && e.exp > now ? { n: e.n + 1, exp: e.exp } : { n: 1, exp: now + 60_000 };
  if (hits.size > 10000) hits.clear();
  hits.set(ip, next);
  return next.n > 20;
}

const done = (res, status) => { res.statusCode = status; res.end(); };

// Insert if new (first_seen is only ever set here), then refresh the row.
async function write(visitor_id, now, full) {
  const ins = await sb("visitors?on_conflict=visitor_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ visitor_id, first_seen: now, ...full }),
  });
  if (!ins.ok) throw new Error(`insert ${ins.status} ${(await ins.text()).slice(0, 200)}`);
  const upd = await sb(`visitors?visitor_id=eq.${visitor_id}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(full),
  });
  if (!upd.ok) throw new Error(`update ${upd.status} ${(await upd.text()).slice(0, 200)}`);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return done(res, 405);
  if (!sameSite(req)) return done(res, 403);

  // Only the real site counts: previews and local dev would add you as a new visitor each time.
  const env = process.env.VERCEL_ENV;
  if (env !== "production" && process.env.TRACK_ALL_ENVS !== "1") return done(res, 204);
  if (!supabaseReady()) return done(res, 503);

  const ua = String(req.headers["user-agent"] || "");
  const ip = clientIp(req);
  if (throttled(ip)) return done(res, 429);

  let body;
  try { body = await readJson(req); } catch { return done(res, 400); }
  const visitor_id = clip(body?.visitor_id, 64);
  if (!UUID.test(visitor_id)) return done(res, 400);

  const now = new Date().toISOString();
  const page = clip(body.page, 200) || "/";
  const beat = { page, last_seen: now };

  try {
    if (body.kind === "beat") {
      const r = await sb(`visitors?visitor_id=eq.${visitor_id}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal,count=exact" },
        body: JSON.stringify(beat),
      });
      // Row exists: done. Otherwise fall through and create it.
      if (r.ok && !/\/0$/.test(r.headers.get("content-range") || "")) return done(res, 204);
    }

    // Label bots instead of dropping them: the User-Agent, the page's own webdriver flag, then BotID.
    // Only on full writes; heartbeats for an existing row skip this.
    let bot = uaBot(ua) || (body.automated === true ? "automated browser" : null);
    if (!bot && (await isBot(req))) bot = req.botid?.isVerifiedBot ? "verified bot" : "flagged by BotID";

    const full = {
      ...beat,
      ...deviceInfo(ua),
      ...geo(req),
      ip,
      org: "Unknown",
      is_bot: Boolean(bot),
      bot,
      referrer: clip(body.referrer, 300) || "Direct",
      screen: /^\d{2,5}x\d{2,5}$/.test(body.screen || "") ? body.screen : "Unknown",
    };
    await write(visitor_id, now, full).catch(async (e) => {
      // Before supabase/visitors_bots.sql has run the bot columns don't exist; record the visit anyway.
      if (!/is_bot|bot/.test(e.message)) throw e;
      const { is_bot, bot: _bot, ...rest } = full;
      await write(visitor_id, now, rest);
    });
    return done(res, 204);
  } catch (e) {
    console.error("visit write failed", e?.message);
    return done(res, 502);
  }
}
