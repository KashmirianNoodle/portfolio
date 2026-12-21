import { motion } from "framer-motion";
import Section from "./Section";
import { skills } from "../../data/content";

const GROUPS = [
  ["languages", "Languages"],
  ["backend", "Backend"],
  ["data", "Data"],
  ["aws", "AWS"],
  ["ai", "AI & LLM"],
  ["ops", "Tooling"],
];

export function Marquee() {
  const items = [...skills.backend, ...skills.data, ...skills.aws.slice(0, 8), ...skills.ai];
  const row = items.map((s, i) => (
    <span key={`${s}-${i}`} className="flex items-center gap-8 pr-8">
      <span className="font-serif text-4xl md:text-6xl italic text-paper/90 whitespace-nowrap">{s}</span>
      <span className="text-signal text-2xl">✳</span>
    </span>
  ));
  return (
    <div className="overflow-hidden border-y hairline py-6" aria-hidden="true">
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
        {row}
        {row}
      </div>
    </div>
  );
}

export default function Skills() {
  return (
    <Section id="skills" index="06" label="skills · dependencies" title={<>What's in my <span className="font-serif italic font-normal text-signal">package.json</span></>}>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <motion.pre
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="whitespace-pre-wrap break-words rounded-2xl border hairline bg-coal/70 p-6 font-mono text-[13px] leading-7"
        >
          <span className="text-dust">{"{"}</span>
          {"\n"}  <span className="text-signal">"name"</span>: <span className="text-live">"mir-shafeeq"</span>,
          {"\n"}  <span className="text-signal">"version"</span>: <span className="text-live">"4.3.0"</span>,
          {"\n"}  <span className="text-signal">"engines"</span>: {"{ "}<span className="text-signal">"node"</span>: <span className="text-live">"&gt;=18"</span>, <span className="text-signal">"coffee"</span>: <span className="text-live">"*"</span>{" }"},
          {"\n"}  <span className="text-signal">"dependencies"</span>: {"{"}
          {GROUPS.map(([key], gi) => (
            <span key={key}>
              {"\n"}    <span className="text-signal">"{key}"</span>: [
              {skills[key].map((s, i) => (
                <span key={s}>
                  <span className="text-live">"{s}"</span>
                  {i < skills[key].length - 1 ? ", " : ""}
                </span>
              ))}
              ]{gi < GROUPS.length - 1 ? "," : ""}
            </span>
          ))}
          {"\n"}  {"}"}
          {"\n"}<span className="text-dust">{"}"}</span>
        </motion.pre>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border hairline bg-[rgba(237,230,214,0.12)]">
          {GROUPS.map(([key, label]) => (
            <div key={key} className="bg-ink p-5">
              <p className="label text-signal">{label}</p>
              <p className="mt-3 text-sm leading-relaxed text-paper/85">{skills[key].join(" · ")}</p>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
