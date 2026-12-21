import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { prefersReducedMotion } from "../lib/motion";

const GREETINGS = ["Hello", "नमस्ते", "السلام علیکم", "Hola", "Bonjour", "こんにちは", "你好", "Hallo", "Ciao", "Olá", "안녕하세요", "Merhaba"];
const KEY = "intro-seen";
const DURATION = 1800;

export default function Preloader() {
  const [show, setShow] = useState(() => {
    try {
      return !sessionStorage.getItem(KEY) && !prefersReducedMotion();
    } catch {
      return false;
    }
  });
  const [count, setCount] = useState(0);
  const [word, setWord] = useState(0);

  useEffect(() => {
    if (!show) return;
    document.documentElement.style.overflow = "hidden";
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min((now - start) / DURATION, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setCount(Math.round(eased * 100));
      if (p < 1) raf = requestAnimationFrame(tick);
      else
        setTimeout(() => {
          try {
            sessionStorage.setItem(KEY, "1");
          } catch { /* ignore */ }
          setShow(false);
          window.__introDone = true;
          window.dispatchEvent(new Event("intro-done"));
        }, 250);
    };
    raf = requestAnimationFrame(tick);
    const iv = setInterval(() => setWord((w) => (w + 1) % GREETINGS.length), 150);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(iv);
      document.documentElement.style.overflow = "";
    };
  }, [show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="preloader"
          className="fixed inset-0 z-[200] flex flex-col justify-between bg-ink p-8 md:p-12 text-paper"
          exit={{ clipPath: "inset(0 0 100% 0)" }}
          initial={{ clipPath: "inset(0 0 0% 0)" }}
          transition={{ duration: 0.8, ease: [0.76, 0, 0.24, 1] }}
        >
          <p className="text-xs uppercase tracking-[0.3em] text-white/40 code-font">opening realtime connection · mir/shafeeq</p>

          <div className="flex items-center gap-4">
            <span className="h-2 w-2 rounded-full bg-signal animate-pulse" />
            <span className="font-serif italic text-6xl md:text-8xl">{GREETINGS[word]}</span>
          </div>

          <div className="flex items-end justify-between">
            <div className="h-px flex-1 mr-8 bg-paper/10 overflow-hidden">
              <div className="h-full bg-primary" style={{ width: `${count}%` }} />
            </div>
            <span className="text-6xl md:text-8xl tabular-nums text-signal font-mono">
              {String(count).padStart(3, "0")}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
