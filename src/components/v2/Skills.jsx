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

const K = ({ children }) => <span className="text-signal">"{children}"</span>;
const V = ({ children }) => <span className="text-live">"{children}"</span>;
// depth 1 = 2ch indent; continuation lines sit 2ch further in.
const Line = ({ depth, children }) => (
  <div style={{ paddingLeft: `${depth * 2 + 2}ch`, textIndent: "-2ch" }}>{children}</div>
);

export default function Skills() {
  return (
    <Section id="skills" index="06" label="skills · dependencies" title={<>What's in my <span className="font-serif italic font-normal text-signal">package.json</span></>}>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          role="figure"
          aria-label="Skills, written as a package.json"
          className="rounded-2xl border hairline bg-coal/70 p-6 font-mono text-[13px] leading-7 break-words"
        >
          {/* One block per line; a hanging indent keeps wrapped values under their key. */}
          <Line depth={0}><span className="text-dust">{"{"}</span></Line>
          <Line depth={1}><K>name</K>: <V>mir-shafeeq</V>,</Line>
          <Line depth={1}><K>version</K>: <V>4.3.0</V>,</Line>
          <Line depth={1}><K>engines</K>: {"{ "}<K>node</K>: <V>{">=18"}</V>, <K>coffee</K>: <V>*</V>{" }"},</Line>
          <Line depth={1}><K>dependencies</K>: {"{"}</Line>
          {GROUPS.map(([key], gi) => (
            <Line key={key} depth={2}>
              <K>{key}</K>: [
              {skills[key].map((s, i) => (
                <span key={s}>
                  <V>{s}</V>
                  {i < skills[key].length - 1 ? ", " : ""}
                </span>
              ))}
              ]{gi < GROUPS.length - 1 ? "," : ""}
            </Line>
          ))}
          <Line depth={1}>{"}"}</Line>
          <Line depth={0}><span className="text-dust">{"}"}</span></Line>
        </motion.div>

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
