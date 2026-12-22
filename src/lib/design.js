// System designs for the stack playground: one shape for every source
// (Mir's real stack, the pre-built library, the AI, and other visitors' broadcasts).
//
// design = {
//   id, title, summary,
//   nodes:    [{ id, label, kind }],
//   edges:    [[a, b]],                     derived from the flows; extra edges optional
//   flows:    [{ name, method, path, async, hops: [{ id, ms, note }] }],
//   failure:  { node, title, effect, hops } | null,
//   tradeoffs: [string], cost, breaksFirst,
// }
// Everything is treated as untrusted text: it is clamped here and only ever rendered as text.

export const KINDS = [
  "client", "cdn", "gateway", "auth", "compute", "worker", "queue", "pubsub", "stream",
  "cache", "db", "storage", "search", "llm", "external", "realtime",
];
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "WS", "EVENT", "CRON"];

const str = (v, max) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const idOf = (v) => str(String(v ?? ""), 40).toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
const msOf = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(30000, Math.max(0, n)) : 0;
};

function cleanHops(raw, ids) {
  if (!Array.isArray(raw)) return [];
  const out = raw
    .slice(0, 9)
    .map((h) => ({ id: idOf(h?.id ?? h), ms: msOf(h?.ms), note: str(h?.note, 90) }))
    .filter((h) => ids.has(h.id));
  return out.filter((h, i) => i === 0 || h.id !== out[i - 1].id);
}

/** Normalise a design from any source. Returns null if it can't be drawn. */
export function validateDesign(raw) {
  if (!raw || typeof raw !== "object") return null;

  const ids = new Set();
  const nodes = [];
  for (const n of Array.isArray(raw.nodes) ? raw.nodes.slice(0, 16) : []) {
    const id = idOf(n?.id);
    if (!id || ids.has(id)) continue;
    ids.add(id);
    nodes.push({ id, label: str(n?.label, 26) || id, kind: KINDS.includes(n?.kind) ? n.kind : "compute" });
    if (nodes.length === 12) break;
  }
  if (nodes.length < 2) return null;

  const flows = (Array.isArray(raw.flows) ? raw.flows : [])
    .slice(0, 4)
    .map((f) => {
      const hops = cleanHops(f?.hops, ids);
      if (hops.length < 2) return null;
      const m = String(f?.method ?? "").toUpperCase();
      return {
        name: str(f?.name, 40) || "Request",
        method: METHODS.includes(m) ? m : f?.async ? "EVENT" : "GET",
        path: str(f?.path, 40) || "/",
        async: Boolean(f?.async),
        hops,
      };
    })
    .filter(Boolean);
  if (!flows.length) return null;

  let failure = null;
  const fNode = idOf(raw.failure?.node);
  if (fNode && ids.has(fNode)) {
    const hops = cleanHops(raw.failure.hops, ids);
    failure = {
      node: fNode,
      title: str(raw.failure.title, 60) || "A component fails",
      effect: str(raw.failure.effect, 200),
      hops: hops.length >= 2 ? hops : null,
    };
  }

  const edges = [];
  const seen = new Set();
  const add = (a, b) => {
    if (!a || !b || a === b || !ids.has(a) || !ids.has(b)) return;
    const k = [a, b].sort().join("|");
    if (seen.has(k) || edges.length >= 24) return;
    seen.add(k);
    edges.push([a, b]);
  };
  for (const f of flows) f.hops.forEach((h, i) => i && add(f.hops[i - 1].id, h.id));
  failure?.hops?.forEach((h, i) => i && add(failure.hops[i - 1].id, h.id));
  if (Array.isArray(raw.edges)) for (const e of raw.edges.slice(0, 24)) if (Array.isArray(e)) add(idOf(e[0]), idOf(e[1]));

  // Nodes nothing connects to would float alone; drop them.
  const used = new Set(edges.flat());
  if (failure && !used.has(failure.node)) failure = null;

  return {
    id: str(raw.id, 40).replace(/[^a-z0-9-]/gi, "") || `d-${Math.random().toString(36).slice(2, 8)}`,
    title: str(raw.title, 48) || "Untitled system",
    summary: str(raw.summary, 260),
    nodes: nodes.filter((n) => used.has(n.id)),
    edges,
    flows,
    failure,
    tradeoffs: (Array.isArray(raw.tradeoffs) ? raw.tradeoffs : []).map((t) => str(t, 160)).filter(Boolean).slice(0, 3),
    cost: str(raw.cost, 90),
    breaksFirst: str(raw.breaksFirst, 200),
  };
}

/** Left-to-right layers by distance from where the first request starts. */
export function layoutDesign(d) {
  const adj = new Map(d.nodes.map((n) => [n.id, []]));
  for (const [a, b] of d.edges) {
    adj.get(a)?.push(b);
    adj.get(b)?.push(a);
  }
  const root = d.flows[0].hops[0].id;
  const layer = new Map([[root, 0]]);
  const queue = [root];
  while (queue.length) {
    const cur = queue.shift();
    for (const nb of adj.get(cur) ?? []) {
      if (!layer.has(nb)) {
        layer.set(nb, layer.get(cur) + 1);
        queue.push(nb);
      }
    }
  }
  let max = Math.max(...layer.values());
  for (const n of d.nodes) if (!layer.has(n.id)) layer.set(n.id, ++max);

  const count = max + 1;
  const byLayer = Array.from({ length: count }, () => []);
  for (const n of d.nodes) byLayer[layer.get(n.id)].push(n.id);

  const dx = count > 1 ? Math.min(2.4, 10.5 / (count - 1)) : 0;
  const tallest = Math.max(...byLayer.map((l) => l.length));
  const pos = {};
  byLayer.forEach((col, l) => {
    const n = col.length;
    const dy = n > 1 ? Math.min(1.8, 4.4 / (n - 1)) : 0;
    col.forEach((id, i) => {
      const y = n > 1 ? ((n - 1) / 2 - i) * dy : l % 2 ? 0.3 : -0.2;
      pos[id] = [(l - (count - 1) / 2) * dx, y, (((i + l) % 3) - 1) * 0.35];
    });
  });
  return { pos, layer: Object.fromEntries(layer), width: (count - 1) * dx, height: tallest > 1 ? 4.4 : 1 };
}

/** Closest pre-built design for a prompt (used when the AI is unavailable). */
export function matchLibrary(prompt, library) {
  const p = ` ${String(prompt).toLowerCase()} `;
  let best = null;
  let score = 0;
  for (const d of library) {
    const s = (d.keywords ?? []).reduce((a, k) => a + (p.includes(k) ? (k.length > 4 ? 2 : 1) : 0), 0);
    if (s > score) {
      score = s;
      best = d;
    }
  }
  return best ?? library.find((d) => d.id === "generic") ?? library[0];
}

export const totalMs = (hops) => hops.reduce((a, h) => a + h.ms, 0);
