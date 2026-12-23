import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import Section from "./Section";
import ContactForm from "./ContactForm";
import Magnetic from "../Magnetic";
import { useLive } from "../live/LiveProvider";
import { profile } from "../../data/content";
import { timeIn, useNow } from "../../lib/clock";

/* global __BUILD_SHA__ */
const BUILD_SHA = typeof __BUILD_SHA__ !== "undefined" ? __BUILD_SHA__ : "dev";

export default function Contact() {
  const [copied, setCopied] = useState(false);
  const { me, peers } = useLive();
  const now = useNow(1000);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${profile.email}`;
    }
  };

  return (
    <>
      <Section id="contact" index="07" label="contact · say hello">
        <h2 className="text-[13vw] md:text-[9vw] xl:text-[8.5rem] font-semibold leading-[0.85] tracking-tight">
          Let's build
          <br />
          something that
          <br />
          <span className="font-serif italic font-normal text-signal">stays up.</span>
        </h2>

        <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-end">
          <ContactForm />
          <div className="flex flex-col gap-8">
            <div>
              <p className="label mb-4">or reach me directly</p>
              <div className="flex flex-wrap items-center gap-3">
                <Magnetic>
                  <button
                    onClick={copy}
                    data-cursor={copied ? "copied" : "copy"}
                    className="flex items-center gap-3 rounded-full bg-paper px-7 py-4 text-lg font-medium text-ink transition hover:bg-signal"
                  >
                    {profile.email}
                    {copied ? <Check size={18} /> : <Copy size={18} />}
                  </button>
                </Magnetic>
                {[
                  ["LinkedIn", profile.linkedin],
                  ["GitHub", profile.github],
                  ["Résumé", profile.resume],
                ].map(([label, href]) => (
                  <a
                    key={label}
                    href={href}
                    target={href.startsWith("http") ? "_blank" : undefined}
                    rel="noreferrer"
                    className="flex items-center gap-1 rounded-full border border-paper/25 px-5 py-4 transition hover:border-signal hover:text-signal"
                  >
                    {label} <ArrowUpRight size={16} />
                  </a>
                ))}
              </div>
            </div>
            <p className="label max-w-xs">
              It's <span className="text-paper">{timeIn(profile.timezone, now, { second: undefined })}</span> in India (UTC+5:30). Working remotely with teams across US & EU hours.
            </p>
          </div>
        </div>
      </Section>

      <footer className="border-t hairline">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 md:px-8 py-6 font-mono text-[11px] text-dust md:flex-row md:items-center md:justify-between">
          <span>© {new Date().getFullYear()} Mir Shafeeq</span>
          <span>
            You're <span style={{ color: me?.color }}>{me?.name}</span>
            {peers.length > 1 ? ` · with ${peers.length - 1} other${peers.length > 2 ? "s" : ""}` : ""}
          </span>
          <span>
            React · Three.js · Supabase Realtime · build <span className="text-signal">{BUILD_SHA}</span>
          </span>
        </div>
      </footer>
    </>
  );
}
