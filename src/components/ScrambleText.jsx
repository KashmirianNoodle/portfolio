import { useCallback, useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../lib/motion";

const GLYPHS = "!<>-_\\/[]{}—=+*^?#01λ$%";

/* Decodes text from random glyphs, left to right. Replays on hover. */
export default function ScrambleText({ text, duration = 900, delay = 0, className = "", as: Tag = "span" }) {
  const [out, setOut] = useState(text);
  const raf = useRef();

  const run = useCallback(() => {
    if (prefersReducedMotion()) return setOut(text);
    cancelAnimationFrame(raf.current);
    const start = performance.now();
    const step = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const revealed = Math.floor(p * text.length);
      let s = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        s += i < revealed || ch === " " ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      setOut(s);
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [text, duration]);

  // Start after the intro loader has finished, so the effect is actually seen.
  useEffect(() => {
    let t;
    const start = () => (t = setTimeout(run, delay));
    const introPending = (() => {
      try {
        return !window.__introDone && !sessionStorage.getItem("intro-seen") && !prefersReducedMotion();
      } catch {
        return false;
      }
    })();
    if (introPending) window.addEventListener("intro-done", start, { once: true });
    else start();
    return () => {
      window.removeEventListener("intro-done", start);
      clearTimeout(t);
      cancelAnimationFrame(raf.current);
    };
  }, [run, delay]);

  return (
    <Tag className={className} onMouseEnter={run} aria-label={text}>
      <span aria-hidden="true">{out}</span>
    </Tag>
  );
}
