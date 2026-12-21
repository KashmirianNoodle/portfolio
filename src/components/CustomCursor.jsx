import { useEffect, useRef, useState } from "react";
import { hasFinePointer, prefersReducedMotion } from "../lib/motion";

const INTERACTIVE = "a, button, [data-cursor], input, textarea, select, [role='button']";

/* A trailing ring that follows the native cursor, grows over interactive elements
   and shows an optional label from data-cursor="…". Mouse devices only. */
export default function CustomCursor() {
  const ring = useRef(null);
  const dot = useRef(null);
  const [enabled] = useState(() => hasFinePointer() && !prefersReducedMotion());
  const [label, setLabel] = useState("");
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const target = { x: -100, y: -100 };
    const pos = { x: -100, y: -100 };
    let raf;

    const onMove = (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
      if (dot.current) dot.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };
    const onOver = (e) => {
      const el = e.target.closest?.(INTERACTIVE);
      setActive(!!el);
      setLabel(el?.getAttribute?.("data-cursor") ?? "");
    };
    const loop = () => {
      pos.x += (target.x - pos.x) * 0.18;
      pos.y += (target.y - pos.y) * 0.18;
      if (ring.current) ring.current.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
      raf = requestAnimationFrame(loop);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseover", onOver);
    raf = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseover", onOver);
      cancelAnimationFrame(raf);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      <div ref={ring} className="pointer-events-none fixed left-0 top-0 z-[150]" aria-hidden="true">
        <div
          className={`-translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border transition-all duration-300 ease-out ${
            active
              ? label
                ? "h-20 w-20 border-primary bg-primary/15 backdrop-blur-sm"
                : "h-12 w-12 border-primary bg-primary/10"
              : "h-8 w-8 border-white/40"
          }`}
        >
          {label && <span className="text-[10px] font-semibold uppercase tracking-wider text-primary code-font">{label}</span>}
        </div>
      </div>
      <div ref={dot} className="pointer-events-none fixed left-0 top-0 z-[150]" aria-hidden="true">
        <div className="-translate-x-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-primary" />
      </div>
    </>
  );
}
