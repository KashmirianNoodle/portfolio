// Safeguards for /api/chat. Files in /api starting with "_" are not routes on Vercel.
//
// Order of checks (cheapest first, nothing reaches the paid model until all pass):
//   1. same-site origin + body size
//   2. Vercel BotID (scripts, curl and headless browsers are rejected)
//   3. rate limits: per-IP per minute, per-IP per day, and a global daily budget
//   4. prompt-injection classifier (Groq llama-prompt-guard-2)
import { createHash } from "node:crypto";
import { checkBotId } from "botid/server";

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

export const LIMITS = {
  perMinute: num(process.env.AI_LIMIT_PER_MINUTE, 6),
  perDay: num(process.env.AI_LIMIT_PER_DAY, 40),
  globalPerDay: num(process.env.AI_LIMIT_GLOBAL_PER_DAY, 1500),
  maxBodyBytes: 16 * 1024,
  maxMessageChars: 500,
  maxTotalChars: 3000,
  maxHistory: 8,
  jailbreakThreshold: 0.8,
};

const onVercel = Boolean(process.env.VERCEL);

/* ---------------- request basics ---------------- */

export function clientIp(req) {
  return (req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
    .toString()
    .split(",")[0]
    .trim();
}

// IPs are only ever stored hashed (salted), never in the clear.
export function ipHash(ip) {
  const salt = process.env.AI_IP_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || "portfolio";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export function sameSite(req) {
  const origin = req.headers.origin;
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin") return false;
  if (!origin) return true;
  try {
    const o = new URL(origin);
    return o.host === req.headers.host || (!onVercel && (o.hostname === "localhost" || o.hostname === "127.0.0.1"));
  } catch {
    return false;
  }
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    if (req.body.length > LIMITS.maxBodyBytes) throw new Error("too large");
    return JSON.parse(req.body);
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > LIMITS.maxBodyBytes) throw new Error("too large");
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

/** Keeps only well-formed user/assistant turns, trimmed to the size limits. */
export function cleanMessages(raw) {
  const list = (Array.isArray(raw) ? raw : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-LIMITS.maxHistory)
    .map((m) => ({ role: m.role, content: m.content.slice(0, LIMITS.maxMessageChars) }));
  // Drop oldest turns until the whole conversation fits the character budget.
  while (list.length > 1 && list.reduce((n, m) => n + m.content.length, 0) > LIMITS.maxTotalChars) list.shift();
  return list;
}

/* ---------------- bot check ---------------- */

export async function isBot(req) {
  try {
    const verdict = await checkBotId({ advancedOptions: { headers: req.headers } });
    const { isBot: bot, isHuman, isVerifiedBot, bypassed } = verdict;
    req.botid = { bot, isHuman, isVerifiedBot, bypassed };
    return bot && !isVerifiedBot;
  } catch (e) {
    // Off Vercel (local dev) BotID can't run; on Vercel, fail closed.
    if (onVercel) {
      console.error("BotID check failed", e?.message);
      return true;
    }
    return false;
  }
}

/* ---------------- rate limits ---------------- */

// Durable limiter: a Supabase function shared by every server instance (see supabase/ai_guard.sql).
async function supabaseTake(hash, limits) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/ai_take`, {
      method: "POST",
      // New-style secret keys (sb_secret_…) go in apikey only; legacy service_role JWTs also as Bearer.
      headers: { apikey: key, ...(key.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${key}` }), "Content-Type": "application/json" },
      body: JSON.stringify({
        p_ip: hash,
        p_per_min: limits.perMinute,
        p_per_day: limits.perDay,
        p_global_day: limits.globalPerDay,
      }),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      console.error("ai_take failed", res.status, (await res.text()).slice(0, 200));
      return null;
    }
    return await res.json(); // 'ok' | 'minute' | 'day' | 'global'
  } catch (e) {
    console.error("ai_take error", e?.message);
    return null;
  }
}

// Fallback limiter, per warm instance. Weaker (instances don't share it) but never absent.
const mem = new Map();
function memoryTake(hash, limits) {
  const now = Date.now();
  const day = new Date().toISOString().slice(0, 10);
  const bump = (k, ttl) => {
    const e = mem.get(k);
    const next = e && e.exp > now ? { n: e.n + 1, exp: e.exp } : { n: 1, exp: now + ttl };
    mem.set(k, next);
    return next.n;
  };
  if (mem.size > 20000) mem.clear();
  const g = bump(`g:${day}`, 86_400_000);
  const d = bump(`d:${hash}:${day}`, 86_400_000);
  const m = bump(`m:${hash}`, 60_000);
  if (g > limits.globalPerDay) return "global";
  if (d > limits.perDay) return "day";
  if (m > limits.perMinute) return "minute";
  return "ok";
}

// `hash` can carry a scope prefix (e.g. "design:<iphash>") so features get separate per-visitor budgets.
// The daily global counter is shared by every AI feature.
export async function takeQuota(hash, limits = LIMITS) {
  const local = memoryTake(hash, limits); // always counted, so a Supabase outage can't remove limits
  if (local !== "ok") return local;
  return (await supabaseTake(hash, limits)) ?? "ok";
}

export const LIMIT_MESSAGES = {
  minute: "Easy there. That's a lot of questions in a minute; give it a moment.",
  day: "You've hit today's question limit. Email works for anything else!",
  global: "The terminal has answered a lot of questions today and is resting. Try tomorrow, or just email.",
};

/* ---------------- prompt-injection filter ---------------- */

export async function looksLikeJailbreak(text, apiKey) {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "meta-llama/llama-prompt-guard-2-86m", messages: [{ role: "user", content: text }] }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return false; // classifier down: the system prompt still holds the line
    const score = Number((await res.json()).choices?.[0]?.message?.content);
    return Number.isFinite(score) && score >= LIMITS.jailbreakThreshold;
  } catch {
    return false;
  }
}
