import { useEffect, useState } from "react";
import { ArrowUpRight, GitCommitHorizontal } from "lucide-react";
import Section from "./Section";
import { useLive } from "../live/LiveProvider";
import { experience, profile } from "../../data/content";
import { hourIn, monthsBetween, relTime, timeIn, useNow } from "../../lib/clock";

/* global __BUILD_SHA__, __BUILD_TIME__ */
const BUILD_SHA = typeof __BUILD_SHA__ !== "undefined" ? __BUILD_SHA__ : "dev";
const BUILD_TIME = typeof __BUILD_TIME__ !== "undefined" ? Date.parse(__BUILD_TIME__) : Date.now();

function statusFor(hour) {
  if (hour < 7) return ["asleep", "probably dreaming in stack traces"];
  if (hour < 10) return ["warming up", "coffee and code review"];
  if (hour < 13) return ["shipping", "heads-down on endpoints"];
  if (hour < 14) return ["lunch", "back soon"];
  if (hour < 19) return ["deep work", "building, testing, deploying"];
  if (hour < 23) return ["side projects", "tinkering (like on this site)"];
  return ["winding down", "reading, not deploying"];
}

function Card({ label, children, className = "", live = false }) {
  return (
    <div className={`relative flex flex-col rounded-2xl border hairline bg-coal/70 p-5 md:p-6 ${className}`}>
      <div className="mb-4 flex items-center gap-2 label">
        {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" />}
        {label}
      </div>
      {children}
    </div>
  );
}

function useGitHubLatest() {
  const [repo, setRepo] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`https://api.github.com/users/${profile.githubUser}/repos?sort=pushed&per_page=1`);
        if (!res.ok) return;
        const [r] = await res.json();
        if (alive && r) setRepo({ name: r.name, url: r.html_url, pushedAt: Date.parse(r.pushed_at), language: r.language });
      } catch { /* offline or rate-limited: card shows a fallback */ }
    };
    load();
    const iv = setInterval(load, 5 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, []);
  return repo;
}

export default function NowSection() {
  const now = useNow(1000);
  const repo = useGitHubLatest();
  const { me } = useLive();
  const hour = hourIn(profile.timezone, now);
  const [state, detail] = statusFor(hour);
  const current = experience[0];
  const months = monthsBetween(current.start, current.end);
  const yourTime = me?.city ? timeIn(Intl.DateTimeFormat().resolvedOptions().timeZone, now, { second: undefined }) : null;

  return (
    <Section id="now" index="01" label="/now · live" title={<>What's happening <span className="font-serif italic font-normal text-signal">right now.</span></>}>
      <div className="grid gap-4 md:grid-cols-6">
        <Card label="local time · India" live className="md:col-span-2">
          <p className="font-mono text-5xl md:text-6xl tabular-nums tracking-tight">{timeIn(profile.timezone, now, { second: undefined })}</p>
          <p className="mt-4 text-paper">
            Status: <span className="text-signal">{state}</span>
          </p>
          <p className="text-dust text-sm">{detail}</p>
          {yourTime && <p className="mt-auto pt-4 label">your time · {me.city} · {yourTime}</p>}
        </Card>

        <Card label="currently" className="md:col-span-2">
          <p className="font-serif text-4xl italic leading-none">{current.company}</p>
          <p className="mt-2 text-paper/80">{current.role}</p>
          <p className="text-dust text-sm">{current.kind}</p>
          <div className="mt-auto pt-6 flex gap-1">
            {Array.from({ length: months }, (_, i) => (
              <span key={i} className={`h-6 flex-1 rounded-sm ${i === months - 1 ? "bg-live animate-pulse" : "bg-signal/80"}`} />
            ))}
          </div>
          <p className="mt-2 label">{months} months in production</p>
        </Card>

        <Card label="latest push · github" live className="md:col-span-2">
          {repo ? (
            <a href={repo.url} target="_blank" rel="noreferrer" className="group" data-cursor="open">
              <p className="flex items-center gap-2 font-mono text-xl text-paper group-hover:text-signal transition">
                <GitCommitHorizontal size={18} /> {repo.name}
                <ArrowUpRight size={16} className="opacity-0 transition group-hover:opacity-100" />
              </p>
              <p className="mt-2 text-dust text-sm">
                pushed <span className="text-paper">{relTime(repo.pushedAt, now)}</span>
                {repo.language ? ` · ${repo.language}` : ""}
              </p>
            </a>
          ) : (
            <a href={profile.github} target="_blank" rel="noreferrer" className="text-dust hover:text-signal">
              github.com/{profile.githubUser}
            </a>
          )}
          <div className="mt-auto pt-6 border-t hairline">
            <p className="label">this site</p>
            <p className="mt-1 font-mono text-sm text-paper">
              deployed {relTime(BUILD_TIME, now)} · <span className="text-signal">{BUILD_SHA}</span>
            </p>
          </div>
        </Card>
      </div>
    </Section>
  );
}
