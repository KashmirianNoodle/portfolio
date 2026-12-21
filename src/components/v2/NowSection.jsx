import Section from "./Section";
import { useLive } from "../live/LiveProvider";
import { experience, profile } from "../../data/content";
import { hourIn, monthsBetween, timeIn, useNow } from "../../lib/clock";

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

export default function NowSection() {
  const now = useNow(1000);
  const { me } = useLive();
  const hour = hourIn(profile.timezone, now);
  const [state, detail] = statusFor(hour);
  const current = experience[0];
  const months = monthsBetween(current.start, current.end);
  const yourTime = me?.city ? timeIn(Intl.DateTimeFormat().resolvedOptions().timeZone, now, { second: undefined }) : null;

  return (
    <Section id="now" index="01" label="/now · live" title={<>What's happening <span className="font-serif italic font-normal text-signal">right now.</span></>}>
      <div className="grid gap-4 md:grid-cols-6">
        <Card label="local time · India" live className="md:col-span-3">
          <p className="font-mono text-5xl md:text-6xl tabular-nums tracking-tight">{timeIn(profile.timezone, now, { second: undefined })}</p>
          <p className="mt-4 text-paper">
            Status: <span className="text-signal">{state}</span>
          </p>
          <p className="text-dust text-sm">{detail}</p>
          {yourTime && <p className="mt-auto pt-4 label">your time · {me.city} · {yourTime}</p>}
        </Card>

        <Card label="currently" className="md:col-span-3">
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
      </div>
    </Section>
  );
}
