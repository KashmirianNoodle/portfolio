// POST /api/contact: the contact form.
//
// Every message is saved to Supabase (`messages`, see supabase/messages.sql) and
// emailed through Resend. Either one is enough for the visitor to get "sent";
// both failing returns an error that points to the email address instead.
//
// Checks, cheapest first: same-site, BotID, honeypot + fill time, field
// validation, then per-visitor limits (2 a minute, 6 a day).
//
// Env: RESEND_API_KEY, CONTACT_TO (the inbox; on Resend's free tier without a
// verified domain it must be the address the Resend account was made with),
// optional CONTACT_FROM (default "Portfolio <onboarding@resend.dev>").
import { clientIp, ipHash, sameSite, readJson, isBot, takeQuota } from "./_guard.js";
import { sb, supabaseReady } from "./_supabase.js";

export const TOPICS = { job: "A job", project: "A project", hello: "Just saying hi" };
const LIMITS = { perMinute: 2, perDay: 6, globalPerDay: 1_000_000 };
const MIN_FILL_MS = 1500; // from page load; people take far longer, naive bots far less
const EMAIL = /^[^\s@<>()",;:]{1,64}@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

const json = (res, status, data) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
};

// Collapses control characters (keeps newlines in the message body).
const clean = (v, max, multiline = false) =>
  typeof v === "string"
    ? v
        .replace(multiline ? /[^\S\n]+/g : /\s+/g, " ")
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, max)
    : "";

export function validate(body) {
  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const topic = TOPICS[body.topic] ? body.topic : null;
  const message = clean(body.message, 2000, true);
  if (!name) return { error: "Add your name." };
  if (!EMAIL.test(email)) return { error: "That email doesn't look right." };
  if (!topic) return { error: "Pick what it's about." };
  if (message.length < 10) return { error: "Say a little more (10 characters or so)." };
  return { name, email, topic, message };
}

async function sendEmail(m, meta) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO;
  if (!key || !to) return { ok: false, reason: "not configured" };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM || "Portfolio <onboarding@resend.dev>",
        to: [to],
        reply_to: m.email, // hitting reply answers the visitor
        subject: `${TOPICS[m.topic]} · ${m.name}`,
        text: `${m.message}\n\n— ${m.name} <${m.email}>\n${TOPICS[m.topic]}${meta.country ? ` · ${meta.country}` : ""} · sent from the portfolio contact form`,
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      console.error("resend failed", r.status, detail);
      return { ok: false, reason: `resend ${r.status}`, detail };
    }
    return { ok: true };
  } catch (e) {
    console.error("resend error", e?.message);
    return { ok: false, reason: "resend unreachable" };
  }
}

async function save(m, meta, emailed) {
  if (!supabaseReady()) return false;
  try {
    const r = await sb("messages", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ name: m.name, email: m.email, topic: m.topic, body: m.message, emailed, ...meta }),
    });
    if (!r.ok) console.error("messages insert failed", r.status, (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e) {
    console.error("messages insert error", e?.message);
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "method" });
  if (!sameSite(req)) return json(res, 403, { error: "Forbidden." });
  if (await isBot(req)) return json(res, 403, { error: "Automated traffic isn't allowed here." });

  let body;
  try {
    body = await readJson(req);
  } catch {
    return json(res, 400, { error: "Bad request." });
  }

  // Bots that slip past BotID tend to fill every field and submit instantly.
  // Pretend it worked so they don't learn anything.
  if (body.website || !(Number(body.elapsed) >= MIN_FILL_MS)) return json(res, 200, { ok: true });

  const m = validate(body);
  if (m.error) return json(res, 400, { error: m.error });

  const hash = ipHash(clientIp(req));
  const quota = await takeQuota(`contact:${hash}`, LIMITS);
  if (quota !== "ok") {
    return json(res, 429, {
      error: quota === "minute" ? "One moment. That was quick; try again in a minute." : "That's a lot of messages for one day. Email works too!",
    });
  }

  const meta = {
    visitor_id: clean(body.visitor_id, 64) || null,
    ip_hash: hash,
    country: clean(String(req.headers["x-vercel-ip-country"] || ""), 4) || null,
  };
  const mail = await sendEmail(m, meta);
  const saved = await save(m, meta, mail.ok);

  if (!mail.ok && !saved) return json(res, 503, { error: "Couldn't send right now. Please email me instead." });
  return json(res, 200, { ok: true });
}
