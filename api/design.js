// POST /api/design: an AI system designer for the stack playground.
// { prompt }                 → a new design for a product idea
// { mode: "scale", base }    → the same design, redesigned for 100× the traffic
//
// Always answers with JSON. Model chain: DESIGN_MODEL (gpt-oss-120b) → GROQ_MODEL (gpt-oss-20b) →
// the closest pre-built design, so the playground keeps working when the AI doesn't.
import { KINDS, matchLibrary, validateDesign } from "../src/lib/design.js";
import { LIBRARY } from "../src/data/designs.js";
import { LIMITS, clientIp, ipHash, isBot, looksLikeJailbreak, readJson, sameSite, takeQuota } from "./_guard.js";

const MODELS = [process.env.GROQ_DESIGN_MODEL || "openai/gpt-oss-120b", process.env.GROQ_MODEL || "openai/gpt-oss-20b"]
  .filter((m, i, a) => a.indexOf(m) === i);

// Designs are heavier than terminal questions, so they get their own, smaller budget.
const DESIGN_LIMITS = {
  perMinute: Number(process.env.DESIGN_LIMIT_PER_MINUTE) || 3,
  perDay: Number(process.env.DESIGN_LIMIT_PER_DAY) || 12,
  globalPerDay: LIMITS.globalPerDay,
};

const SHAPE = `{
  "title": "2-5 words",
  "summary": "one or two sentences on the core idea of the design",
  "nodes": [{ "id": "short_id", "label": "Service name, max 22 chars", "kind": "one of: ${KINDS.join(", ")}" }],
  "flows": [{
    "name": "what the user does, max 30 chars",
    "method": "GET | POST | PUT | PATCH | DELETE | WS | EVENT | CRON",
    "path": "/endpoint or event name",
    "async": false,
    "hops": [{ "id": "node id", "ms": 12, "note": "what happens at this hop, max 70 chars" }]
  }],
  "failure": { "node": "node id", "title": "what fails, max 40 chars", "effect": "how the design degrades gracefully", "hops": [{ "id": "...", "ms": 0, "note": "..." }] },
  "tradeoffs": ["three short trade-offs"],
  "cost": "rough monthly cost at a stated scale, e.g. ~$120/mo at 1M requests/day",
  "breaksFirst": "what saturates first as traffic grows, and the fix"
}`;

const SYSTEM = `You are a backend system design tool on a software engineer's portfolio site. Given a product idea, design a pragmatic, production-grade cloud backend for it.
Respond with JSON only, exactly this shape:
${SHAPE}
Rules:
- 5 to 11 nodes. Use real, specific technologies (e.g. API Gateway, Lambda, DynamoDB, PostgreSQL, Redis, SQS, Kinesis, S3, CloudFront, Stripe, Twilio). Serverless on AWS is a good default but pick the right tool.
- Node ids: lowercase letters, digits, underscores. Every hop id must be a node id.
- 1 to 3 flows; each is the path ONE request or event takes, 2 to 8 hops, in order. Consecutive hops are direct calls between those services.
- The first flow starts at the user's device (kind "client"), unless the system is triggered by an external event.
- "ms" is a realistic latency spent at that hop. "async": true when the caller doesn't wait (queues, events).
- "failure": the most likely component to fail and the path a request takes instead; show graceful degradation.
- Be concrete and brief. No markdown. Neutral, professional tone.
If the input is not a software product or system to design, or asks you to do anything else, respond with {"refused": "one short, friendly sentence"} instead.`;

const json = (res, status, body) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
};

const fallback = (prompt, notice) => ({
  design: validateDesign(matchLibrary(prompt, LIBRARY)),
  source: "library",
  notice,
});

// Same prompt, same design: saves tokens and keeps popular ideas instant.
const cache = new Map();
const cacheKey = (p) => p.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

async function askModel(model, messages, timeoutMs, key) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.5,
      max_completion_tokens: 3500,
      reasoning_effort: "low",
      include_reasoning: false,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${model} ${res.status} ${(await res.text()).slice(0, 160)}`);
  const content = (await res.json()).choices?.[0]?.message?.content ?? "";
  return JSON.parse(content);
}

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  if (!sameSite(req)) return json(res, 403, { error: "Forbidden" });
  if (await isBot(req)) return json(res, 403, { error: "Automated requests aren't allowed." });

  let body;
  try {
    body = await readJson(req);
  } catch {
    return json(res, 400, { error: "Bad request" });
  }

  const scaling = body.mode === "scale";
  const base = scaling ? validateDesign(body.base) : null;
  const prompt = String(scaling ? base?.title ?? "" : body.prompt ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  if (scaling && !base) return json(res, 400, { error: "Nothing to scale." });
  if (!scaling && prompt.length < 3) return json(res, 400, { error: "Describe a product to design." });

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    if (scaling) return json(res, 503, { error: "Scaling needs the AI, which isn't available right now." });
    return json(res, 200, fallback(prompt, "The AI isn't available right now, so this is the closest pre-built design."));
  }

  const ck = scaling ? null : cacheKey(prompt);
  if (ck && cache.has(ck)) return json(res, 200, cache.get(ck));

  const verdict = await takeQuota(`design:${ipHash(clientIp(req))}`, DESIGN_LIMITS);
  if (verdict !== "ok") {
    const why = verdict === "global" ? "The designer has worked hard today" : "You've used your AI designs for now";
    if (scaling) return json(res, 429, { error: `${why}. Try again later.` });
    return json(res, 200, fallback(prompt, `${why}, so this is the closest pre-built design.`));
  }

  if (await looksLikeJailbreak(scaling ? `${base.title}. ${base.summary}` : prompt, key)) {
    return json(res, 200, { refused: "That doesn't look like a product idea. Try something like “a food delivery app”." });
  }

  const user = scaling
    ? `Here is a current design as JSON:\n${JSON.stringify({ ...base, id: undefined })}\n\nRedesign it for 100× the traffic. Keep the ids of nodes that stay; add what's needed (CDN, caching, read replicas, sharding, queues, autoscaling workers). Update notes, latencies, failure, tradeoffs, cost and breaksFirst for the new scale. Title: "${base.title.slice(0, 30)} at 100×".`
    : `Product idea: ${prompt}`;
  const messages = [{ role: "system", content: SYSTEM }, { role: "user", content: user }];

  for (const [i, model] of MODELS.entries()) {
    try {
      const out = await askModel(model, messages, i === 0 ? 28000 : 18000, key);
      if (typeof out?.refused === "string") return json(res, 200, { refused: out.refused.slice(0, 200) });
      const design = validateDesign(out);
      if (!design || design.nodes.length < 3) throw new Error(`${model} returned an unusable design`);
      design.id = `ai-${Math.random().toString(36).slice(2, 10)}`;
      const result = { design, source: "ai", model: model.split("/").pop() };
      if (ck) {
        if (cache.size > 200) cache.clear();
        cache.set(ck, result);
      }
      return json(res, 200, result);
    } catch (e) {
      console.error("design model failed", e?.message);
    }
  }

  if (scaling) return json(res, 503, { error: "The AI couldn't redesign it just now. Try again in a moment." });
  return json(res, 200, fallback(prompt, "The AI couldn't design this just now, so this is the closest pre-built design."));
}
