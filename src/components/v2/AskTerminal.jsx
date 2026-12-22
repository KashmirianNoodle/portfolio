import { useCallback, useEffect, useRef, useState } from "react";
import { useInView } from "framer-motion";
import { experience, profile, skills } from "../../data/content";
import { prefersReducedMotion } from "../../lib/motion";

/*
 * An interactive terminal. Built-in commands answer instantly; anything else is
 * a question for the AI (/api/chat → Groq), streamed back token by token.
 */

const BOOT = [
  ["whoami", `${profile.name} · ${profile.role}`],
  ["cat stack.txt", "Node.js · TypeScript · Express · Lambda · PostgreSQL · DynamoDB · Redis · Bedrock"],
  ["uptime", "4+ years in production · currently at Playback Health"],
];

const SUGGESTIONS = [
  "What did Mir build at Playback Health?",
  "How much AWS experience does he have?",
  "Has he worked with LLMs?",
  "Is he a fit for a senior backend role?",
];

const HELP = `commands
  help         this list
  whoami       who is this
  stack        what I work with
  experience   where I've worked
  contact      how to reach me
  resume       download my résumé
  clear        clear the screen
anything else is sent to the AI, e.g. "what's his strongest skill?"`;

function builtin(cmd) {
  const c = cmd.trim().toLowerCase();
  if (c === "help" || c === "?") return HELP;
  if (c === "whoami") return `${profile.name}\n${profile.role} · ${profile.tagline}\n${profile.summary}`;
  if (c === "stack" || c === "ls skills") return Object.entries(skills).map(([k, v]) => `${k.padEnd(10)} ${v.join(", ")}`).join("\n");
  if (c === "experience" || c === "ls jobs")
    return experience.map((j) => `${(j.end ? `${j.start} → ${j.end}` : `${j.start} → now`).padEnd(18)} ${j.role} @ ${j.company}`).join("\n");
  if (c === "contact") return `email     ${profile.email}\nlinkedin  ${profile.linkedin}\ngithub    ${profile.github}`;
  if (c === "ls") return "about.txt  stack.txt  experience/  work/  resume.pdf";
  if (c === "pwd") return "/home/mir/portfolio";
  if (c.startsWith("sudo")) return "nice try. but you can email instead: " + profile.email;
  if (c === "exit") return "there is no escape. (scroll down instead)";
  return null;
}

const ts = () => new Date().toLocaleTimeString("en-GB", { hour12: false });

// Soft per-visit cap (the server enforces the real limits).
const SESSION_KEY = "ai-questions";
const SESSION_MAX = 15;
const askedThisVisit = () => Number(sessionStorage.getItem(SESSION_KEY) || 0);

export default function AskTerminal() {
  const wrap = useRef(null);
  const screen = useRef(null);
  const input = useRef(null);
  const inView = useInView(wrap, { once: true, margin: "-120px" });
  const [lines, setLines] = useState([]); // {id, kind: 'cmd'|'out'|'ai'|'err', text, at}
  const [typing, setTyping] = useState(""); // boot animation text
  const [booted, setBooted] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [past, setPast] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const convo = useRef([]); // AI conversation history
  const pending = useRef(null); // a question from the command palette, waiting for the boot
  const [pendingTick, setPendingTick] = useState(0);

  const push = useCallback((line) => {
    const id = `${Date.now()}-${Math.random()}`;
    setLines((l) => [...l, { id, at: ts(), ...line }]);
    return id;
  }, []);

  // Boot sequence: type a few commands, like the old hero terminal.
  useEffect(() => {
    if (!inView) return;
    if (prefersReducedMotion() || pending.current) {
      BOOT.forEach(([c, o]) => {
        push({ kind: "cmd", text: c });
        push({ kind: "out", text: o });
      });
      setBooted(true);
      return;
    }
    let cancelled = false;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      push({ kind: "sys", text: "connected · ai: online · type `help` or just ask" });
      for (const [cmd, out] of BOOT) {
        for (let i = 1; i <= cmd.length; i++) {
          if (cancelled) return;
          setTyping(cmd.slice(0, i));
          await sleep(45);
        }
        await sleep(250);
        setTyping("");
        push({ kind: "cmd", text: cmd });
        push({ kind: "out", text: out });
        await sleep(500);
      }
      setBooted(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [inView, push]);

  // Follow new output only while the reader is at the bottom; don't yank them away from history.
  const stick = useRef(true);
  const [hasAbove, setHasAbove] = useState(false);
  const onScroll = () => {
    const el = screen.current;
    if (!el) return;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setHasAbove(el.scrollTop > 4);
  };
  useEffect(() => {
    const el = screen.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines, typing]);

  const ask = async (question) => {
    if (askedThisVisit() >= SESSION_MAX) {
      push({ kind: "err", text: `that's ${SESSION_MAX} questions this visit. for anything else: ${profile.email}` });
      return;
    }
    sessionStorage.setItem(SESSION_KEY, String(askedThisVisit() + 1));
    convo.current = [...convo.current, { role: "user", content: question }].slice(-8);
    const id = push({ kind: "ai", text: "" });
    setBusy(true);
    let answer = "";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: convo.current }),
      });
      if (!res.ok || !res.body) throw new Error((await res.text().catch(() => "")) || `error ${res.status}`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        answer += dec.decode(chunk, { stream: true });
        setLines((l) => l.map((x) => (x.id === id ? { ...x, text: answer } : x)));
      }
      if (!answer.trim()) throw new Error("no answer came back. try rephrasing?");
      convo.current = [...convo.current, { role: "assistant", content: answer }];
    } catch (e) {
      setLines((l) => l.map((x) => (x.id === id ? { ...x, kind: "err", text: `ai: ${e.message}` } : x)));
      convo.current = convo.current.slice(0, -1);
    } finally {
      setBusy(false);
      input.current?.focus({ preventScroll: true });
    }
  };

  const run = (raw) => {
    const cmd = raw.trim();
    if (!cmd || busy) return;
    stick.current = true;
    setPast((p) => [cmd, ...p].slice(0, 30));
    setCursor(-1);
    setValue("");
    if (cmd.toLowerCase() === "clear") return setLines([]);
    push({ kind: "cmd", text: cmd });
    if (cmd.toLowerCase() === "resume") {
      window.open(profile.resume, "_blank");
      return push({ kind: "out", text: "opening resume.pdf…" });
    }
    const out = builtin(cmd);
    if (out) return push({ kind: "out", text: out });
    ask(cmd);
  };

  // Questions sent from the command palette: run now, or once the terminal is ready.
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    const onAsk = (e) => {
      const q = e.detail?.question?.trim();
      if (q) pending.current = q;
      setPendingTick((t) => t + 1);
    };
    window.addEventListener("palette:ask", onAsk);
    return () => window.removeEventListener("palette:ask", onAsk);
  }, []);
  useEffect(() => {
    if (!booted || busy || !pending.current) return;
    const q = pending.current;
    pending.current = null;
    runRef.current(q);
  }, [booted, busy, pendingTick]);

  const onKey = (e) => {
    if (e.key === "Enter") run(value);
    else if (e.key === "ArrowUp" && past.length) {
      e.preventDefault();
      const n = Math.min(cursor + 1, past.length - 1);
      setCursor(n);
      setValue(past[n]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const n = cursor - 1;
      setCursor(n);
      setValue(n >= 0 ? past[n] : "");
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    }
  };

  const prompt = (
    <span className="shrink-0">
      <span className="text-live">guest</span>
      <span className="text-dust">@</span>
      <span className="text-signal">mir</span>
      <span className="text-dust">:~$</span>
    </span>
  );

  return (
    <div ref={wrap}>
      <div
        className="overflow-hidden rounded-2xl border hairline bg-[#0f0e0b] shadow-[0_30px_80px_-30px_rgba(255,90,31,0.25)]"
        onClick={() => booted && input.current?.focus({ preventScroll: true })}
      >
        <div className="flex items-center gap-2 border-b hairline px-4 py-3">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
          <span className="ml-3 font-mono text-xs text-dust">guest@mir: ~ — zsh</span>
          <span className="ml-auto flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-dust">
            <span className={`h-1.5 w-1.5 rounded-full ${busy ? "bg-signal animate-pulse" : "bg-live"}`} />
            {busy ? "thinking" : "ai ready"}
          </span>
        </div>

        <div className="relative">
        {/* Fade at the top edge when there's earlier output, so it's clear the terminal scrolls on its own. */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-10 bg-gradient-to-b from-[#0f0e0b] to-transparent transition-opacity ${hasAbove ? "opacity-100" : "opacity-0"}`}
        />
        <div ref={screen} onScroll={onScroll} className="h-[min(340px,55svh)] md:h-[420px] overflow-y-auto px-4 py-4 font-mono text-[13px] leading-6 md:px-6" aria-live="polite">
          {lines.map((l) => (
            <div key={l.id} className="animate-fadeIn">
              {l.kind === "cmd" && (
                <p className="flex gap-2">
                  {prompt}
                  <span className="text-paper break-all">{l.text}</span>
                  <span className="ml-auto hidden text-dust/50 sm:inline">{l.at}</span>
                </p>
              )}
              {l.kind === "out" && <pre className="mb-3 whitespace-pre-wrap text-paper/80">{l.text}</pre>}
              {l.kind === "sys" && <p className="mb-3 text-dust"># {l.text}</p>}
              {l.kind === "err" && <p className="mb-3 text-signal">{l.text}</p>}
              {l.kind === "ai" && (
                <pre className="mb-3 whitespace-pre-wrap border-l-2 border-signal/60 pl-3 text-paper/90">
                  {l.text || <span className="text-dust">thinking…</span>}
                  {busy && l === lines[lines.length - 1] && <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-signal" />}
                </pre>
              )}
            </div>
          ))}

          {!booted && typing && (
            <p className="flex gap-2">
              {prompt}
              <span className="text-paper">{typing}</span>
              <span className="inline-block h-5 w-2 animate-pulse bg-paper" />
            </p>
          )}

          {booted && (
            <label className="flex items-center gap-2">
              {prompt}
              <input
                ref={input}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={onKey}
                disabled={busy}
                maxLength={500}
                spellCheck={false}
                autoComplete="off"
                placeholder={busy ? "" : "ask anything about my work…"}
                aria-label="Terminal input"
                className="min-w-0 flex-1 bg-transparent text-[16px] md:text-[13px] text-paper caret-signal outline-none placeholder:text-dust/50"
              />
            </label>
          )}
        </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="label mr-1">try</span>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            disabled={!booted || busy}
            onClick={() => run(s)}
            className="rounded-full border hairline px-3.5 py-3 md:py-2 text-[13px] leading-none text-paper/85 transition hover:border-signal hover:text-signal focus-visible:border-signal focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {s}
          </button>
        ))}
      </div>
      <p className="mt-3 font-mono text-[11px] text-dust">
        Answers are generated by an AI model (via Groq) from my résumé, so they can occasionally be wrong. The résumé is the source of truth.
      </p>
    </div>
  );
}
