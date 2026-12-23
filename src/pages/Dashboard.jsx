import { useCallback, useEffect, useState } from "react";
import { Lock, RefreshCw, Bot, User, Mail, Check, CornerUpLeft } from "lucide-react";
import { parseTimestamp } from "../lib/time";
import { relTime, useNow } from "../lib/clock";

const ACTIVE_WINDOW = 5 * 60 * 1000;
const REFRESH_MS = 15000;
const KEY_STORE = "dashboard-key"; // this tab only; closing it logs you out

const known = (v) => v && v !== "Unknown";
const isBot = (v) => Boolean(v.is_bot);

const countBy = (rows, pick) =>
  rows.reduce((acc, v) => {
    const val = pick(v) || "Unknown";
    acc[val] = (acc[val] || 0) + 1;
    return acc;
  }, {});
const top = (obj, n = 6) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
const refHost = (r) => {
  if (!known(r) || r === "Direct") return "Direct";
  try {
    return new URL(r).hostname.replace(/^www\./, "");
  } catch {
    return r;
  }
};

/*
 * Admin dashboard. Data comes from /api/dashboard, which checks the key on the
 * server (DASHBOARD_KEY) and reads Supabase with the secret key. Nothing here
 * talks to the database directly, and the key is not in the site's JavaScript.
 */
export default function Dashboard() {
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY_STORE) || "");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [rows, setRows] = useState(null);
  const [updated, setUpdated] = useState(null);
  const [loading, setLoading] = useState(false);
  const [audience, setAudience] = useState("people"); // people | bots | all
  const [tab, setTab] = useState("active"); // active | all
  const [messages, setMessages] = useState(null); // null until supabase/messages.sql has run
  const [view, setView] = useState("visitors"); // visitors | inbox
  const now = useNow(5000);

  const lock = () => {
    sessionStorage.removeItem(KEY_STORE);
    setKey("");
    setRows(null);
    setInput("");
  };

  const load = useCallback(async (k) => {
    setLoading(true);
    try {
      const r = await fetch("/api/dashboard", { headers: { Authorization: `Bearer ${k}` }, cache: "no-store" });
      const data = await r.json().catch(() => ({}));
      if (r.status === 401 || r.status === 429) {
        sessionStorage.removeItem(KEY_STORE);
        setKey("");
        setRows(null);
        setError(data.error || "Wrong key.");
        return;
      }
      if (!r.ok) return setError(data.error || `Could not load (HTTP ${r.status}).`);
      sessionStorage.setItem(KEY_STORE, k);
      setError("");
      setRows(data.visitors);
      setMessages(data.messages ?? null);
      setUpdated(Date.now());
    } catch {
      setError("Network error, retrying…");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!key) return;
    load(key);
    const t = setInterval(() => document.visibilityState === "visible" && load(key), REFRESH_MS);
    return () => clearInterval(t);
  }, [key, load]);

  const markRead = async (id) => {
    setMessages((list) => list?.map((m) => (m.id === id && !m.read_at ? { ...m, read_at: new Date().toISOString() } : m)));
    try {
      await fetch("/api/dashboard", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ read: id }),
      });
    } catch {
      /* stays read locally; the next refresh shows the server state */
    }
  };

  /* ---------------- login ---------------- */
  if (!key || rows === null) {
    return (
      <div className="min-h-screen bg-ink text-paper flex items-center justify-center p-6">
        {key && !error ? (
          <p className="label flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-live animate-pulse" /> loading
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (input.trim()) setKey(input.trim());
            }}
            className="w-full max-w-sm rounded-2xl border hairline bg-coal p-7"
          >
            <p className="label">
              <span className="text-signal">mir/shafeeq</span> · internal
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              Visitor <span className="font-serif italic font-normal text-signal">dashboard</span>
            </h1>
            <label className="mt-6 block">
              <span className="label">Dashboard key</span>
              <input
                type="password"
                autoFocus
                autoComplete="current-password"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="mt-2 w-full rounded-lg border hairline bg-ink px-3 py-2.5 font-mono text-sm outline-none transition focus:border-signal"
              />
            </label>
            <button className="mt-4 w-full rounded-full bg-signal py-2.5 font-medium text-ink transition hover:bg-paper">
              Open
            </button>
            {error && <p className="mt-3 font-mono text-xs text-signal">{error}</p>}
          </form>
        )}
      </div>
    );
  }

  /* ---------------- data ---------------- */
  const unread = messages?.filter((m) => !m.read_at).length || 0;
  const people = rows.filter((v) => !isBot(v));
  const bots = rows.filter(isBot);
  const scoped = audience === "people" ? people : audience === "bots" ? bots : rows;
  const active = scoped.filter((v) => now - parseTimestamp(v.last_seen) < ACTIVE_WINDOW);
  const newToday = scoped.filter((v) => now - parseTimestamp(v.first_seen) < 86_400_000);
  const countries = countBy(scoped, (v) => v.country);
  const table = tab === "active" ? active : scoped;

  const kpis = [
    { label: "Active now", sub: "last 5 min", value: active.length, live: true },
    { label: "New", sub: "last 24h", value: newToday.length },
    { label: audience === "bots" ? "Bots" : audience === "people" ? "People" : "Visitors", sub: "all time", value: scoped.length },
    { label: "Countries", sub: "known", value: Object.keys(countries).filter(known).length },
  ];

  const cards = [
    { title: "Countries", entries: top(countries) },
    { title: "Last page", note: "where each visitor was last seen", entries: top(countBy(scoped, (v) => v.page)) },
    { title: "Referrers", entries: top(countBy(scoped, (v) => refHost(v.referrer))) },
    { title: "Browsers", entries: top(countBy(scoped, (v) => v.browser)) },
    { title: "Devices", entries: top(countBy(scoped, (v) => v.device)) },
    audience === "people"
      ? { title: "OS", entries: top(countBy(scoped, (v) => v.os)) }
      : { title: "Bot type", entries: top(countBy(bots, (v) => v.bot)) },
  ];

  /* ---------------- view ---------------- */
  return (
    <div className="min-h-screen bg-ink text-paper">
      <header className="sticky top-0 z-10 border-b hairline bg-ink/85 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-[1400px] items-center justify-between gap-4 px-4 md:px-8">
          <div className="flex items-center gap-4">
            <a href="/" className="text-sm font-semibold tracking-tight">
              mir<span className="text-signal">/</span>shafeeq
            </a>
            <nav className="flex rounded-full border hairline p-0.5 font-mono text-[11px]" aria-label="Dashboard view">
              {[
                ["visitors", "Visitors", User],
                ["inbox", "Inbox", Mail],
              ].map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => setView(id)}
                  aria-current={view === id ? "page" : undefined}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 transition ${view === id ? "bg-paper text-ink" : "text-dust hover:text-paper"}`}
                >
                  <Icon size={11} /> {label}
                  {id === "inbox" && unread > 0 && <span className="rounded-full bg-signal px-1.5 text-[10px] leading-4 text-ink">{unread}</span>}
                </button>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="label flex items-center gap-2">
              <span className={`h-1.5 w-1.5 rounded-full ${error ? "bg-signal" : "bg-live"} ${loading ? "animate-pulse" : ""}`} />
              {error ? <span className="text-signal normal-case tracking-normal">{error}</span> : <>updated {updated ? relTime(updated, now) : "…"}</>}
            </span>
            <button onClick={() => load(key)} title="Refresh now" className="rounded-full border hairline p-1.5 text-dust transition hover:border-signal hover:text-signal">
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
            <button onClick={lock} className="label flex items-center gap-1.5 rounded-full border hairline px-3 py-1.5 transition hover:border-signal hover:text-signal">
              <Lock size={11} /> lock
            </button>
          </div>
        </div>
      </header>

      {view === "inbox" ? (
        <Inbox messages={messages} unread={unread} now={now} onRead={markRead} />
      ) : (
      <main className="mx-auto max-w-[1400px] px-4 py-10 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h1 className="text-4xl md:text-6xl font-semibold tracking-tight leading-[0.95]">
            Who's <span className="font-serif italic font-normal text-signal">here.</span>
          </h1>
          {/* Audience filter: bots are recorded but kept out of the people numbers. */}
          <div className="flex rounded-full border hairline p-1 font-mono text-xs" role="tablist" aria-label="Audience">
            {[
              ["people", "People", people.length, User],
              ["bots", "Bots", bots.length, Bot],
              ["all", "All", rows.length, null],
            ].map(([id, label, n, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={audience === id}
                onClick={() => setAudience(id)}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition ${audience === id ? "bg-paper text-ink" : "text-dust hover:text-paper"}`}
              >
                {Icon && <Icon size={12} />} {label} <span className="opacity-60">{n}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border hairline bg-[rgba(237,230,214,0.12)] md:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="bg-ink p-5 md:p-6">
              <p className="label flex items-center gap-2">
                {k.live && <span className={`h-1.5 w-1.5 rounded-full ${k.value ? "bg-live animate-pulse" : "bg-dust/50"}`} />}
                {k.label}
              </p>
              <p className={`mt-3 text-4xl md:text-5xl font-semibold tabular-nums tracking-tight ${k.live && k.value ? "text-live" : ""}`}>{k.value}</p>
              <p className="mt-1 font-mono text-[11px] text-dust">{k.sub}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const max = c.entries[0]?.[1] || 1;
            return (
              <div key={c.title} className="rounded-2xl border hairline bg-coal p-5">
                <p className="label text-signal">{c.title}</p>
                {c.note && <p className="mt-1 font-mono text-[10px] text-dust/70">{c.note}</p>}
                <ul className="mt-4 space-y-2.5">
                  {c.entries.length === 0 && <li className="font-mono text-xs text-dust">no data yet</li>}
                  {c.entries.map(([label, count]) => (
                    <li key={label}>
                      <div className="flex justify-between gap-3 text-sm">
                        <span className={`truncate ${known(label) ? "text-paper/90" : "text-dust"}`}>{label}</span>
                        <span className="font-mono text-xs text-dust tabular-nums">{count}</span>
                      </div>
                      <div className="mt-1 h-1 rounded-full bg-paper/10">
                        <div
                          className={`h-1 rounded-full ${known(label) ? "bg-signal" : "bg-dust/50"}`}
                          style={{ width: `${(count / max) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <section className="mt-6 rounded-2xl border hairline bg-coal">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline p-4">
            <div className="flex gap-2 font-mono text-xs">
              {[
                ["active", `Active · ${active.length}`],
                ["all", `All · ${scoped.length}`],
              ].map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`rounded-full border px-3.5 py-1.5 transition ${tab === id ? "border-signal text-signal" : "hairline text-dust hover:text-paper"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="label hidden md:block">newest activity first</p>
          </div>

          {table.length === 0 ? (
            <p className="p-10 text-center font-mono text-sm text-dust">
              {tab === "active" ? "Nobody here right now." : "Nothing recorded yet."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full font-mono text-xs">
                <thead>
                  <tr className="border-b hairline text-left">
                    {["Visitor", "Last seen", "Location", "Device", "Page", "Referrer", "Screen", "IP", "First seen"].map((h) => (
                      <th key={h} className="label whitespace-nowrap px-4 py-3 font-normal">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.map((v) => {
                    const last = parseTimestamp(v.last_seen);
                    const live = now - last < ACTIVE_WINDOW;
                    return (
                      <tr key={v.visitor_id} className="border-b hairline last:border-0 transition hover:bg-paper/[0.03]">
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="flex items-center gap-2">
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${live ? "bg-live" : "bg-dust/40"}`} />
                            <span className="text-paper">{v.visitor_id?.slice(0, 8)}</span>
                            {isBot(v) && (
                              <span className="flex items-center gap-1 rounded-full border border-signal/40 px-2 py-0.5 text-[10px] text-signal" title={v.bot || "bot"}>
                                <Bot size={10} /> {v.bot || "bot"}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3" title={new Date(last).toLocaleString()}>
                          <span className={live ? "text-live" : "text-dust"}>{relTime(last, now)}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="text-paper/90">{[v.city, v.country].filter(known).join(", ") || "Unknown"}</span>
                          {known(v.timezone) && <span className="block text-[10px] text-dust">{v.timezone}</span>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-paper/90">
                          {v.browser} <span className="text-dust">· {v.os} · {v.device}</span>
                        </td>
                        <td className="max-w-[180px] truncate whitespace-nowrap px-4 py-3 text-paper/90" title={v.page}>{v.page}</td>
                        <td className="max-w-[160px] truncate px-4 py-3 text-dust" title={v.referrer}>{refHost(v.referrer)}</td>
                        <td className="px-4 py-3 text-dust">{v.screen}</td>
                        <td className="max-w-[130px] truncate whitespace-nowrap px-4 py-3 text-dust" title={v.ip}>{v.ip}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-dust" title={new Date(parseTimestamp(v.first_seen)).toLocaleString()}>
                          {new Date(parseTimestamp(v.first_seen)).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
      )}
    </div>
  );
}

const TOPIC_LABEL = { job: "A job", project: "A project", hello: "Just saying hi" };

function Inbox({ messages, unread, now, onRead }) {
  return (
    <main className="mx-auto max-w-[900px] px-4 py-10 md:px-8">
      <h1 className="text-4xl md:text-6xl font-semibold tracking-tight leading-[0.95]">
        Inbox<span className="font-serif italic font-normal text-signal">.</span>
      </h1>
      <p className="label mt-3">
        {messages === null ? "not set up" : `${messages.length} message${messages.length === 1 ? "" : "s"} · ${unread} unread`}
      </p>

      {messages === null ? (
        <p className="mt-8 rounded-2xl border hairline bg-coal p-6 font-mono text-sm text-dust">
          The messages table doesn't exist yet. Run <span className="text-paper">supabase/messages.sql</span> in the Supabase SQL editor.
          Until then, contact-form messages still arrive by email.
        </p>
      ) : messages.length === 0 ? (
        <p className="mt-8 rounded-2xl border hairline bg-coal p-10 text-center font-mono text-sm text-dust">No messages yet.</p>
      ) : (
        <ul className="mt-8 space-y-3">
          {messages.map((m) => {
            const at = parseTimestamp(m.created_at);
            const isNew = !m.read_at;
            return (
              <li key={m.id} className={`rounded-2xl border bg-coal p-5 transition ${isNew ? "border-signal/50" : "hairline"}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {isNew && <span className="h-2 w-2 rounded-full bg-signal" title="unread" />}
                  <span className="font-semibold">{m.name}</span>
                  <a href={`mailto:${m.email}`} className="font-mono text-xs text-dust hover:text-signal">{m.email}</a>
                  <span className="rounded-full border hairline px-2.5 py-0.5 font-mono text-[10px] text-paper/80">{TOPIC_LABEL[m.topic] || m.topic}</span>
                  <span className="ml-auto font-mono text-[11px] text-dust" title={new Date(at).toLocaleString()}>
                    {relTime(at, now)}{m.country ? ` · ${m.country}` : ""}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-paper/90">{m.body}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <a
                    href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${TOPIC_LABEL[m.topic] || "your message"}`)}`}
                    onClick={() => onRead(m.id)}
                    className="flex items-center gap-1.5 rounded-full bg-paper px-3 py-1.5 text-ink transition hover:bg-signal"
                  >
                    <CornerUpLeft size={11} /> reply
                  </a>
                  {isNew && (
                    <button onClick={() => onRead(m.id)} className="flex items-center gap-1.5 rounded-full border hairline px-3 py-1.5 text-dust transition hover:border-signal hover:text-signal">
                      <Check size={11} /> mark read
                    </button>
                  )}
                  <span className={`ml-auto ${m.emailed ? "text-dust" : "text-signal"}`}>{m.emailed ? "emailed" : "email failed · only here"}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
