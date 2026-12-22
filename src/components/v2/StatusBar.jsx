import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search } from "lucide-react";
import { useLive } from "../live/LiveProvider";
import { SHORTCUT } from "../CommandPalette";
import { profile } from "../../data/content";
import { uptime, useNow } from "../../lib/clock";

const NAV = [
  ["now", "Now"],
  ["ask", "Ask"],
  ["stack", "Stack"],
  ["experience", "Experience"],
  ["work", "Work"],
  ["contact", "Contact"],
];

export default function StatusBar() {
  const now = useNow(1000);
  const { peers, connected, section } = useLive();
  const [open, setOpen] = useState(false);
  const online = Math.max(1, peers.length);

  // Esc also closes the phone menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
    {/* Tap anywhere outside the open phone menu to close it. It sits beside the header,
        not inside: the header's backdrop-blur would shrink a fixed child to the header's size. */}
    <AnimatePresence>
      {open && (
        <motion.div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-ink/50 md:hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={() => setOpen(false)}
        />
      )}
    </AnimatePresence>
    <header className="fixed inset-x-0 top-0 z-50 border-b hairline bg-ink/80 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-[1400px] items-center gap-4 px-4 md:px-8 font-mono text-[11px] uppercase tracking-[0.14em]">
        <a href="#top" className="-my-2 py-3 font-sans text-sm font-semibold normal-case tracking-normal text-paper">
          mir<span className="text-signal">/</span>shafeeq
        </a>

        {/* Name, career uptime, presence and nav; the local time lives in its own sections. */}
        <span className="flex items-center gap-2 text-dust" title={connected ? "People on this page right now (Supabase Realtime)" : "Connecting…"}>
          <span className="relative flex h-1.5 w-1.5">
            {connected && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-60" />}
            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${connected ? "bg-live" : "bg-dust"}`} />
          </span>
          <span className="tabular-nums text-paper">{online}</span> online
        </span>

        <span className="hidden text-dust lg:inline" title="Time since my first production deploy, Sep 2022">
          uptime <span className="tabular-nums text-paper">{uptime(profile.careerStart, now)}</span>
        </span>

        <span className="ml-auto" />

        <nav className="hidden items-center gap-5 md:flex">
          {NAV.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={section === id ? "true" : undefined}
              className={`relative transition hover:text-signal ${section === id ? "text-paper" : "text-dust"}`}
            >
              {label}
              <span className={`absolute -bottom-1 left-0 h-px bg-signal transition-all duration-300 ${section === id ? "w-full" : "w-0"}`} />
            </a>
          ))}
        </nav>

        <button
          onClick={() => window.dispatchEvent(new Event("palette:open"))}
          className="hidden items-center gap-2 rounded-md border hairline px-2 py-1 text-dust transition hover:border-signal hover:text-signal md:flex"
          aria-label="Open command palette"
          title="Jump anywhere, copy email, or ask the AI"
        >
          <Search size={11} />
          <span className="normal-case tracking-normal">{SHORTCUT}</span>
        </button>

        <button
          onClick={() => {
            setOpen(false);
            window.dispatchEvent(new Event("palette:open"));
          }}
          className="px-3 py-3.5 text-paper md:hidden"
          aria-label="Open command palette"
        >
          <Search size={15} />
        </button>
        <button className="-mr-3 px-3 py-3.5 md:hidden text-paper" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
          {open ? "close" : "menu"}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            className="overflow-hidden border-t hairline md:hidden"
          >
            <div className="flex flex-col px-4 py-3">
              {NAV.map(([id, label], i) => (
                <a
                  key={id}
                  href={`#${id}`}
                  onClick={() => setOpen(false)}
                  aria-current={section === id ? "true" : undefined}
                  className={`flex items-baseline gap-3 py-2 font-serif text-3xl italic ${section === id ? "text-signal" : "text-paper"}`}
                >
                  <span className="font-mono text-[11px] not-italic text-signal">0{i + 1}</span>
                  {label}
                </a>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
    </>
  );
}
