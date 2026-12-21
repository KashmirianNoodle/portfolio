import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useLive } from "../live/LiveProvider";

/*
 * A page section that reports to the realtime room when it's being read,
 * and shows who else is reading it right now.
 */
export default function Section({ id, index, label, title, children, className = "" }) {
  const ref = useRef(null);
  const { peers, me, setSection } = useLive();

  useEffect(() => {
    const el = ref.current;
    const io = new IntersectionObserver(
      ([e]) => e.isIntersecting && setSection(id),
      { rootMargin: "-45% 0px -45% 0px" } // the section crossing the middle of the screen
    );
    io.observe(el);
    return () => io.disconnect();
  }, [id, setSection]);

  const readers = peers.filter((p) => p.section === id && p.id !== me?.id);

  return (
    <section id={id} ref={ref} data-live-section={id} className={`relative mx-auto max-w-[1400px] px-4 md:px-8 py-24 md:py-32 -scroll-mt-4 md:-scroll-mt-12 ${className}`}>
      {(label || title) && (
        <div className="mb-12 md:mb-16">
          <div className="flex items-center gap-4 border-t hairline pt-4">
            <span className="label text-signal">{index}</span>
            <span className="label min-w-0">{label}</span>
            <span className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap label">
              {readers.length > 0 ? (
                <>
                  <span className="flex -space-x-1">
                    {readers.slice(0, 5).map((r) => (
                      <span key={r.id} className="h-2.5 w-2.5 rounded-full ring-2 ring-ink" style={{ background: r.color }} title={r.name} />
                    ))}
                  </span>
                  <span className="text-paper">{readers.length}</span> reading now
                </>
              ) : (
                <span className="hidden sm:inline opacity-60">just you here</span>
              )}
            </span>
          </div>
          {title && (
            <motion.h2
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
              className="mt-6 max-w-5xl text-4xl md:text-6xl lg:text-7xl font-semibold leading-[0.95] tracking-tight"
            >
              {title}
            </motion.h2>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
