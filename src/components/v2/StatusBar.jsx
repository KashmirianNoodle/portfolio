import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLive } from "../live/LiveProvider";

const NAV = [
  ["now", "Now"],
  ["ask", "Ask"],
  ["stack", "Stack"],
  ["experience", "Experience"],
  ["work", "Work"],
  ["contact", "Contact"],
];

export default function StatusBar() {
  const { peers, connected, section } = useLive();
  const [open, setOpen] = useState(false);
  const online = Math.max(1, peers.length);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b hairline bg-ink/80 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-[1400px] items-center gap-4 px-4 md:px-8 font-mono text-[11px] uppercase tracking-[0.14em]">
        <a href="#top" className="font-sans text-sm font-semibold normal-case tracking-normal text-paper">
          mir<span className="text-signal">/</span>shafeeq
        </a>

        {/* Kept to name, presence and nav: time and career length live in their sections. */}
        <span className="flex items-center gap-2 text-dust" title={connected ? "People on this page right now (Supabase Realtime)" : "Connecting…"}>
          <span className="relative flex h-1.5 w-1.5">
            {connected && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-60" />}
            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${connected ? "bg-live" : "bg-dust"}`} />
          </span>
          <span className="tabular-nums text-paper">{online}</span> online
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

        <button className="md:hidden text-paper" onClick={() => setOpen((o) => !o)} aria-label="Menu">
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
  );
}
