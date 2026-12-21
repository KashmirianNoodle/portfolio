import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLive } from "../live/LiveProvider";
import { profile } from "../../data/content";
import { timeIn, uptime, useNow } from "../../lib/clock";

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
  const { peers, connected } = useLive();
  const [open, setOpen] = useState(false);
  const online = Math.max(1, peers.length);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b hairline bg-ink/80 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-[1400px] items-center gap-4 px-4 md:px-8 font-mono text-[11px] uppercase tracking-[0.14em]">
        <a href="#top" className="font-sans text-sm font-semibold normal-case tracking-normal text-paper">
          mir<span className="text-signal">/</span>shafeeq
        </a>

        <span className="hidden items-center gap-2 text-live sm:flex">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-70" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-live" />
          </span>
          all systems operational
        </span>

        <span className="hidden text-dust lg:inline">
          IST <span className="tabular-nums text-paper">{timeIn(profile.timezone, now)}</span>
        </span>
        <span className="hidden text-dust xl:inline" title="Time since my first production deploy, Sep 2022">
          uptime <span className="tabular-nums text-paper">{uptime(profile.careerStart, now)}</span>
        </span>

        <span className="ml-auto flex items-center gap-2 text-dust" title={connected ? "Live via Supabase Realtime" : "Connecting…"}>
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-signal" : "bg-dust"}`} />
          <span className="tabular-nums text-paper">{online}</span> online
        </span>

        <nav className="hidden items-center gap-5 md:flex">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="text-dust transition hover:text-signal">
              {label}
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
                  className="flex items-baseline gap-3 py-2 font-serif text-3xl italic text-paper"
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
