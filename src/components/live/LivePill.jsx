import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLive } from "./LiveProvider";

const PAGE_NAMES = {
  "/": "Home",
  "/experience": "Experience",
  "/projects": "Projects",
  "/system-design": "System",
  "/achievements": "Achievements",
  "/skills": "Skills",
  "/contact": "Contact",
};

export default function LivePill() {
  const { peers, connected, me } = useLive();
  const [open, setOpen] = useState(false);
  if (!connected || peers.length === 0) return null;

  const byPage = peers.reduce((acc, p) => {
    const name = PAGE_NAMES[p.page] ?? "Elsewhere";
    acc[name] = (acc[name] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="fixed bottom-6 left-6 z-50">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mb-2 w-56 rounded-xl border border-white/10 bg-black/80 p-3 text-xs backdrop-blur-xl code-font"
          >
            <p className="mb-2 text-white/50">live right now</p>
            <ul className="space-y-1">
              {peers.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                  <span className="text-white/80">{p.id === me?.id ? `${p.name} (you)` : p.name}</span>
                  <span className="ml-auto text-white/40">{PAGE_NAMES[p.page] ?? "…"}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setOpen((o) => !o)}
        data-cursor="who's here"
        className="flex items-center gap-2 rounded-full border border-emerald-400/30 bg-black/70 px-4 py-2 text-xs text-white/80 backdrop-blur-xl hover:border-emerald-400/60 transition code-font"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </span>
        {peers.length} online now
        <span className="hidden sm:inline text-white/40">
          · {Object.entries(byPage).map(([k, v]) => `${v} ${k}`).join(", ")}
        </span>
      </button>
    </div>
  );
}
