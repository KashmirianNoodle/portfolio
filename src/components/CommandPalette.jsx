import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Briefcase, Copy, FileText, Github, Hash, Linkedin, MessageSquare, Send, Sparkles } from "lucide-react";
import { experience, profile } from "../data/content";
import { prefersReducedMotion } from "../lib/motion";

/*
 * ⌘K / Ctrl+K command palette: jump to a section, copy the email, open links,
 * fire a request in the stack demo, open a job, or ask the AI terminal.
 * Talks to the rest of the page through window events, so nothing else needs
 * to know it exists:
 *   palette:open          open it (status bar buttons)
 *   palette:ask           { question } → AskTerminal
 *   palette:send-request  → LiveArchitecture
 *   palette:open-job      { index } → ExperienceUptime
 */

const IS_MAC = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
export const SHORTCUT = IS_MAC ? "⌘K" : "Ctrl K";

const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
const go = (id) => {
  const behavior = prefersReducedMotion() ? "auto" : "smooth";
  if (id === "top") return window.scrollTo({ top: 0, behavior });
  document.getElementById(id)?.scrollIntoView({ behavior, block: "start" });
};

const SECTIONS = [
  ["top", "Home", "hero start intro"],
  ["now", "Now", "status local time current role"],
  ["ask", "Ask the terminal", "ai chat questions"],
  ["stack", "Stack playground", "architecture 3d demo simulated"],
  ["experience", "Experience", "jobs work history career"],
  ["work", "Selected work", "projects shipped"],
  ["skills", "Skills", "package.json dependencies tech"],
  ["contact", "Contact", "email hire reach"],
];

// Every word of the query must appear somewhere in the label or keywords.
const matches = (item, q) => {
  const hay = `${item.label} ${item.keywords || ""} ${item.group}`.toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
};

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const [toast, setToast] = useState(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const returnFocus = useRef(null);
  const toastTimer = useRef(null);

  const notify = useCallback((text) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const items = useMemo(
    () => [
      ...SECTIONS.map(([id, label, keywords]) => ({ id: `go-${id}`, group: "Go to", label, keywords, icon: Hash, run: () => go(id) })),
      {
        id: "write-message",
        group: "Actions",
        label: "Write me a message",
        keywords: "contact form email hire reach send",
        icon: MessageSquare,
        run: () => {
          go("contact");
          setTimeout(() => document.getElementById("contact-name")?.focus({ preventScroll: true }), prefersReducedMotion() ? 0 : 900);
        },
      },
      {
        id: "copy-email",
        group: "Actions",
        label: "Copy email",
        hint: profile.email,
        keywords: "mail contact address",
        icon: Copy,
        run: async () => {
          try {
            await navigator.clipboard.writeText(profile.email);
            notify(`Copied ${profile.email}`);
          } catch {
            notify(profile.email); // clipboard blocked: at least show it
          }
        },
      },
      {
        id: "send-request",
        group: "Actions",
        label: "Send a request through the stack",
        keywords: "packet demo 3d play fire api",
        icon: Send,
        run: () => {
          go("stack");
          setTimeout(() => emit("palette:send-request"), prefersReducedMotion() ? 0 : 700);
        },
      },
      ...experience.map((job, index) => ({
        id: `job-${index}`,
        group: "Experience",
        label: job.company,
        hint: job.role,
        keywords: `${job.role} ${job.kind || ""} job`,
        icon: Briefcase,
        run: () => {
          emit("palette:open-job", { index });
          go("experience");
        },
      })),
      { id: "resume", group: "Links", label: "Open résumé", hint: "PDF", keywords: "resume cv pdf download", icon: FileText, run: () => window.open(profile.resume, "_blank", "noopener") },
      { id: "linkedin", group: "Links", label: "LinkedIn", icon: Linkedin, run: () => window.open(profile.linkedin, "_blank", "noopener") },
      { id: "github", group: "Links", label: "GitHub", icon: Github, run: () => window.open(profile.github, "_blank", "noopener") },
    ],
    [notify]
  );

  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    const found = q ? items.filter((i) => matches(i, q)) : items;
    if (!q) return found;
    // Anything typed can go to the AI; first when nothing else matches.
    const ask = {
      id: "ask-ai",
      group: "Ask AI",
      label: `Ask: "${query.trim()}"`,
      hint: "answers in the terminal",
      icon: Sparkles,
      run: () => {
        go("ask");
        emit("palette:ask", { question: query.trim() });
      },
    };
    return found.length ? [...found, ask] : [ask];
  }, [items, q, query]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setSel(0);
    // Give focus back to where it was, without jumping the page.
    requestAnimationFrame(() => returnFocus.current?.focus?.({ preventScroll: true }));
  }, []);

  const choose = (item) => {
    if (!item) return;
    returnFocus.current = null; // the action decides where the page goes next
    close();
    item.run();
  };

  // Open with ⌘K / Ctrl+K anywhere, "/" when not typing, or the status bar buttons.
  useEffect(() => {
    const show = () => {
      returnFocus.current = document.activeElement;
      setOpen(true);
    };
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (!o) returnFocus.current = document.activeElement;
          return !o;
        });
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !/input|textarea|select/i.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("palette:open", show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("palette:open", show);
    };
  }, []);

  // While open: focus the input and stop the page behind from scrolling.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    inputRef.current?.focus();
    // Esc closes even if focus has wandered off the input.
    const onEsc = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onEsc);
    return () => {
      html.style.overflow = prev;
      window.removeEventListener("keydown", onEsc);
    };
  }, [open, close]);

  // Keep the selected row in view.
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => (s + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => (s - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[sel]);
    } else if (e.key === "Tab") {
      e.preventDefault(); // focus stays in the palette
    }
  };

  const reduced = prefersReducedMotion();
  let lastGroup = null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[90] flex items-start justify-center bg-ink/70 px-3 pt-[12vh] backdrop-blur-sm md:pt-[16vh]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.15 }}
            onMouseDown={(e) => e.target === e.currentTarget && close()}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Command palette"
              className="w-full max-w-xl overflow-hidden rounded-2xl border hairline bg-[#0f0e0b] shadow-[0_40px_100px_-30px_rgba(255,90,31,0.35)]"
              initial={{ y: reduced ? 0 : -8, scale: reduced ? 1 : 0.98 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: reduced ? 0 : -8, scale: reduced ? 1 : 0.98 }}
              transition={{ duration: reduced ? 0 : 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <div className="flex items-center gap-3 border-b hairline px-4">
                <span className="font-mono text-sm text-signal">❯</span>
                <input
                  ref={inputRef}
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSel(0);
                  }}
                  onKeyDown={onKeyDown}
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="palette-list"
                  aria-activedescendant={results[sel] ? `palette-${results[sel].id}` : undefined}
                  aria-autocomplete="list"
                  maxLength={300}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="Jump to, copy, open… or ask anything"
                  className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-paper caret-signal outline-none placeholder:text-dust/60"
                />
                <button onClick={close} className="rounded-md border hairline px-2 py-1 font-mono text-[10px] text-dust hover:text-paper">
                  esc
                </button>
              </div>

              <ul ref={listRef} id="palette-list" role="listbox" className="max-h-[min(60vh,420px)] overflow-y-auto overscroll-contain p-2">
                {results.map((item, idx) => {
                  const Icon = item.icon;
                  const header = item.group !== lastGroup ? item.group : null;
                  lastGroup = item.group;
                  const active = idx === sel;
                  return (
                    <li key={item.id} role="presentation">
                      {header && <p className="label px-3 pb-1.5 pt-3 first:pt-1">{header}</p>}
                      <div
                        id={`palette-${item.id}`}
                        role="option"
                        aria-selected={active}
                        data-idx={idx}
                        onMouseMove={() => sel !== idx && setSel(idx)}
                        onClick={() => choose(item)}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
                          active ? "bg-signal/15 text-paper" : "text-paper/80"
                        }`}
                      >
                        <Icon size={15} className={active ? "text-signal" : "text-dust"} />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.hint && <span className="hidden truncate font-mono text-[11px] text-dust sm:block">{item.hint}</span>}
                        <ArrowRight size={14} className={`shrink-0 transition ${active ? "text-signal opacity-100" : "opacity-0"}`} />
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="hidden items-center gap-4 border-t hairline px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-dust md:flex">
                <span>↑↓ move</span>
                <span>↵ select</span>
                <span>esc close</span>
                <span className="ml-auto">{SHORTCUT} anywhere</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            className="fixed bottom-6 left-1/2 z-[95] rounded-full border hairline bg-coal px-4 py-2.5 font-mono text-xs text-paper shadow-lg"
            initial={{ opacity: 0, y: 10, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 10, x: "-50%" }}
          >
            <span className="mr-2 text-live">●</span>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
