import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { ArrowDownRight, Download } from "lucide-react";
import LiveGlobe from "./LiveGlobe";
import ScrambleText from "../ScrambleText";
import Magnetic from "../Magnetic";
import { useLive } from "../live/LiveProvider";
import { profile } from "../../data/content";

const rise = (delay) => ({
  initial: { y: "110%" },
  animate: { y: 0 },
  transition: { duration: 1, delay, ease: [0.2, 0.8, 0.2, 1] },
});

function PeerList() {
  const { peers, me, connected } = useLive();
  const list = peers.length ? peers : me ? [me] : [];
  const cities = new Set(list.map((p) => p.city));
  return (
    <div className="font-mono text-[11px] text-dust">
      <p className="mb-2 uppercase tracking-[0.18em]">
        <span className="text-paper">{list.length}</span> {list.length === 1 ? "person" : "people"} from{" "}
        <span className="text-paper">{cities.size}</span> {cities.size === 1 ? "place" : "places"} · {connected ? "live" : "connecting…"}
      </p>
      <ul className="space-y-1 max-h-24 overflow-hidden">
        {list.slice(0, 5).map((p) => (
          <li key={p.id} className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
            <span className="text-paper">{p.id === me?.id ? "you" : p.name}</span>
            <span>· {p.city}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Hero() {
  const ref = useRef(null);
  const { setSection } = useLive();
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSection("top"), { rootMargin: "-45% 0px -45% 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [setSection]);

  return (
    <section ref={ref} id="top" data-live-section="top" className="relative min-h-[100svh] overflow-hidden pt-12">
      {/* Globe */}
      <div className="absolute inset-0 md:left-[38%] opacity-70 md:opacity-100">
        <LiveGlobe className="h-full w-full" />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-transparent md:via-ink/40" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />
      {/* Mobile: the globe fills the screen, so fade its top to keep the intro text readable. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-ink via-ink/80 to-transparent md:hidden" />

      <div className="pointer-events-none relative mx-auto flex min-h-[calc(100svh-3rem)] max-w-[1400px] flex-col justify-between px-4 md:px-8 py-10">
        <div className="flex items-start justify-between gap-6">
          <div className="label">
            <p className="flex items-center gap-2 text-paper">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden />
              {profile.role}
            </p>
            {/* Whole items wrap together, so a line never starts with a stray separator. */}
            <ul className="mt-2 flex max-w-[24rem] flex-wrap gap-x-4 gap-y-1 pl-3.5" aria-label="Focus areas">
              {profile.tagline.split(" · ").map((t) => (
                <li key={t} className="whitespace-nowrap">{t}</li>
              ))}
            </ul>
          </div>
          <div className="hidden md:block text-right pointer-events-auto">
            <PeerList />
          </div>
        </div>

        <div>
          <h1 className="font-semibold tracking-tight leading-[0.86] text-[16vw] md:text-[10.5vw] xl:text-[9.5rem]">
            <span className="block overflow-hidden">
              <motion.span className="block" {...rise(0.1)}>
                I build
              </motion.span>
            </span>
            <span className="block overflow-hidden">
              <motion.span className="block font-serif italic font-normal text-signal" {...rise(0.2)}>
                backends
              </motion.span>
            </span>
            <span className="block overflow-hidden">
              <motion.span className="block" {...rise(0.3)}>
                that stay up.
              </motion.span>
            </span>
          </h1>

          <div className="mt-10 flex flex-col gap-8">
            <p className="max-w-md text-paper/80 text-base md:text-lg leading-relaxed">
              Hi, I'm <ScrambleText text={profile.name} className="text-paper font-medium" delay={300} duration={900} />.{" "}
              {profile.summary}
            </p>

            <div className="pointer-events-auto flex flex-wrap items-center gap-3">
              <Magnetic>
                <a
                  href="#stack"
                  data-cursor="play"
                  className="group flex items-center gap-2 rounded-full bg-signal px-6 py-3 font-medium text-ink transition hover:bg-paper"
                >
                  Send a request
                  <ArrowDownRight size={18} className="transition group-hover:rotate-[-45deg]" />
                </a>
              </Magnetic>
              <Magnetic>
                <a
                  href={profile.resume}
                  download
                  data-cursor="pdf"
                  className="flex items-center gap-2 rounded-full border border-paper/25 px-6 py-3 text-paper transition hover:border-signal hover:text-signal"
                >
                  <Download size={16} /> Résumé
                </a>
              </Magnetic>
            </div>
          </div>

          <div className="mt-8 md:hidden pointer-events-auto">
            <PeerList />
          </div>
        </div>
      </div>
    </section>
  );
}
