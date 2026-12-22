import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import Section from "./Section";
import { experience } from "../../data/content";
import { fmtMonth, monthsBetween } from "../../lib/clock";

function UptimeBar({ months, current }) {
  return (
    <div className="flex h-7 items-end gap-[3px]" aria-hidden="true">
      {Array.from({ length: months }, (_, i) => (
        <motion.span
          key={i}
          initial={{ scaleY: 0 }}
          whileInView={{ scaleY: 1 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.025, duration: 0.4 }}
          className={`w-[6px] origin-bottom rounded-[2px] ${current && i === months - 1 ? "bg-live animate-pulse h-full" : "bg-signal/80 h-full"}`}
        />
      ))}
    </div>
  );
}

export default function ExperienceUptime() {
  const [open, setOpen] = useState(0);
  // The command palette can open a specific job.
  useEffect(() => {
    const onOpen = (e) => setOpen(e.detail?.index ?? 0);
    window.addEventListener("palette:open-job", onOpen);
    return () => window.removeEventListener("palette:open-job", onOpen);
  }, []);
  return (
    <Section
      id="experience"
      index="04"
      label="experience · service history"
      title={<>Four teams, <span className="font-serif italic font-normal text-signal">one</span> habit: shipping.</>}
    >
      <ul className="border-b hairline">
        {experience.map((job, idx) => {
          const months = monthsBetween(job.start, job.end);
          const current = !job.end;
          const isOpen = open === idx;
          return (
            <li key={job.company} className="border-t hairline">
              <button
                onClick={() => setOpen(isOpen ? null : idx)}
                className="group grid w-full grid-cols-12 items-center gap-4 py-7 text-left"
                data-cursor={isOpen ? "close" : "open"}
              >
                <span className="col-span-12 md:col-span-2 font-mono text-xs text-dust">
                  {fmtMonth(job.start)} — {current ? <span className="text-live">now</span> : fmtMonth(job.end)}
                </span>
                <span className="col-span-12 md:col-span-4">
                  <span className="block font-serif text-4xl md:text-5xl italic leading-none transition group-hover:text-signal">{job.company}</span>
                  <span className="mt-1 block text-sm text-dust">{job.kind}</span>
                </span>
                <span className="col-span-8 md:col-span-3 text-paper/90">{job.role}</span>
                <span className="col-span-4 md:col-span-3 flex items-center justify-end gap-4">
                  <span className="hidden lg:block">
                    <UptimeBar months={months} current={current} />
                  </span>
                  <span className="font-mono text-xs text-dust whitespace-nowrap">
                    {months} mo · <span className={current ? "text-live" : ""}>{current ? "operational" : "archived"}</span>
                  </span>
                  <Plus size={18} className={`shrink-0 transition ${isOpen ? "rotate-45 text-signal" : ""}`} />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-12 gap-4 pb-10">
                      <div className="col-span-12 md:col-span-2 label">{job.location}</div>
                      <ul className="col-span-12 md:col-span-7 space-y-3">
                        {job.points.map((p, i) => (
                          <li key={i} className="flex gap-3 text-paper/85 leading-relaxed">
                            <span className="mt-2.5 h-1 w-3 shrink-0 bg-signal" />
                            {p}
                          </li>
                        ))}
                      </ul>
                      <div className="col-span-12 md:col-span-3 flex flex-wrap content-start gap-2">
                        {job.stack.map((s) => (
                          <span key={s} className="rounded-full border hairline px-3 py-1 font-mono text-[11px] text-dust">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
