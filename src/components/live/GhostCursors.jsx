import { useEffect, useRef, useState } from "react";
import { useLive } from "./LiveProvider";
import { hasFinePointer } from "../../lib/motion";

const SEND_EVERY_MS = 100;
const STALE_MS = 6000;

/*
 * Shows other visitors' cursors and shares yours (mouse only).
 * Positions are sent relative to the section under the cursor, so they land in
 * the right place even when the other person's screen is a different size.
 */
function locate(clientX, clientY) {
  const sections = document.querySelectorAll("[data-live-section]");
  for (const el of sections) {
    const r = el.getBoundingClientRect();
    if (clientY >= r.top && clientY <= r.bottom) {
      return { sec: el.dataset.liveSection, fy: (clientY - r.top) / r.height, x: clientX / window.innerWidth };
    }
  }
  return null;
}

function resolve(c) {
  const el = document.querySelector(`[data-live-section="${c.sec}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: c.x * window.innerWidth, top: r.top + window.scrollY + c.fy * r.height };
}

export default function GhostCursors() {
  const { peers, send, subscribe, me } = useLive();
  const [cursors, setCursors] = useState({});
  const [, force] = useState(0);
  const othersRef = useRef(false);
  othersRef.current = peers.some((p) => p.id !== me?.id);

  useEffect(() => subscribe("cursor", (c) => setCursors((prev) => ({ ...prev, [c.id]: { ...c, t: Date.now() } }))), [subscribe]);

  // Expire idle cursors; also re-resolve positions after layout changes.
  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now();
      setCursors((prev) => {
        const next = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (now - v.t < STALE_MS) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 1000);
    const onResize = () => force((n) => n + 1);
    window.addEventListener("resize", onResize);
    return () => {
      clearInterval(iv);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    if (!hasFinePointer()) return;
    let last = 0;
    const onMove = (e) => {
      if (!othersRef.current) return;
      const now = performance.now();
      if (now - last < SEND_EVERY_MS) return;
      const where = locate(e.clientX, e.clientY);
      if (!where) return;
      last = now;
      send("cursor", where);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [send]);

  return (
    <div className="pointer-events-none absolute inset-0 z-[45] overflow-hidden" aria-hidden="true">
      {Object.values(cursors).map((c) => {
        const pos = resolve(c);
        if (!pos) return null;
        return (
          <div
            key={c.id}
            className="absolute left-0 top-0 transition-transform duration-150 ease-linear"
            style={{ transform: `translate(${pos.left}px, ${pos.top}px)` }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path d="M3 2l7 19 2.5-7.5L20 11z" fill={c.color} stroke="#0c0b09" strokeWidth="1.2" />
            </svg>
            <span className="ml-3 -mt-1 inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink" style={{ background: c.color }}>
              {c.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
