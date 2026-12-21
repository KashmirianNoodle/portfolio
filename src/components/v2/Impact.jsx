import { useEffect, useRef, useState } from "react";
import { useInView } from "framer-motion";
import { impact } from "../../data/content";

function CountUp({ to, duration = 1400 }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    let raf;
    const tick = (t) => {
      const p = Math.min((t - start) / duration, 1);
      setV(Math.round((1 - Math.pow(1 - p, 4)) * to));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, to, duration]);
  return <span ref={ref}>{v}</span>;
}

export default function Impact() {
  return (
    <div className="border-y hairline">
      <div className="mx-auto grid max-w-[1400px] grid-cols-2 md:grid-cols-5">
        {impact.map((m, i) => (
          <div key={m.label} className={`px-4 md:px-8 py-10 ${i > 0 ? "md:border-l hairline" : ""} ${i % 2 ? "border-l md:border-l hairline" : ""} ${i > 1 ? "border-t md:border-t-0 hairline" : ""}`}>
            <p className="font-serif text-5xl md:text-6xl italic text-paper tabular-nums">
              {m.prefix}
              <CountUp to={m.value} />
              <span className="text-signal">{m.suffix}</span>
            </p>
            <p className="mt-3 max-w-[16ch] text-sm text-dust">{m.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
