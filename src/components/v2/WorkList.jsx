import { useState } from "react";
import { motion } from "framer-motion";
import Section from "./Section";
import { work } from "../../data/content";

export default function WorkList() {
  const [hover, setHover] = useState(null);
  return (
    <Section id="work" index="05" label="selected work" title={<>Things I've <span className="font-serif italic font-normal text-signal">shipped.</span></>}>
      <ul className="border-b hairline" onMouseLeave={() => setHover(null)}>
        {work.map((w, i) => {
          const active = hover === i;
          const dim = hover !== null && !active;
          return (
            <motion.li
              key={w.title}
              onMouseEnter={() => setHover(i)}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, delay: i * 0.05 }}
              className={`relative border-t hairline transition-opacity duration-300 ${dim ? "md:opacity-35" : ""}`}
            >
              {/* sweep highlight */}
              <span
                className={`pointer-events-none absolute inset-0 origin-left bg-signal transition-transform duration-500 ease-[cubic-bezier(.2,.7,.2,1)] ${active ? "scale-x-100" : "scale-x-0"}`}
              />
              <div className={`relative grid grid-cols-12 items-baseline gap-4 py-6 md:py-8 transition-colors duration-300 ${active ? "md:text-ink" : ""}`}>
                <span className="col-span-2 md:col-span-1 font-mono text-xs opacity-60">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="col-span-10 md:col-span-5 text-2xl md:text-4xl font-semibold tracking-tight">{w.title}</h3>
                <p className={`col-span-12 md:col-span-4 text-sm leading-relaxed ${active ? "md:text-ink/80" : "text-dust"}`}>{w.blurb}</p>
                <div className="col-span-12 md:col-span-2 md:text-right">
                  <p className="font-serif text-2xl italic">{w.metric}</p>
                  <p className="font-mono text-[11px] opacity-60">
                    {w.org} · {w.year}
                  </p>
                </div>
                <div className="col-span-12 md:col-start-2 md:col-span-11 flex flex-wrap gap-2">
                  {w.stack.map((s) => (
                    <span key={s} className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${active ? "md:border-ink/30" : "hairline text-dust"}`}>
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </motion.li>
          );
        })}
      </ul>
    </Section>
  );
}
