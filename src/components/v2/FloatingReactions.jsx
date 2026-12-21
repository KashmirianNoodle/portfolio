import { useEffect, useState } from "react";
import { useLive } from "../live/LiveProvider";

/* Emoji reactions from anyone online float up the screen, like a live stream. */
export default function FloatingReactions() {
  const { subscribe } = useLive();
  const [items, setItems] = useState([]);

  useEffect(
    () =>
      subscribe("react", (r) => {
        const key = `${Date.now()}-${Math.random()}`;
        const item = {
          key,
          emoji: r.emoji,
          name: r.name,
          color: r.color,
          left: 8 + Math.random() * 84,
          drift: `${Math.round((Math.random() - 0.5) * 120)}px`,
        };
        setItems((list) => [...list.slice(-30), item]);
        setTimeout(() => setItems((list) => list.filter((i) => i.key !== key)), 3300);
      }),
    [subscribe]
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" aria-hidden="true">
      {items.map((i) => (
        <div key={i.key} className="absolute bottom-0 animate-floatUp text-center" style={{ left: `${i.left}%`, "--drift": i.drift }}>
          <div className="text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,.6)]">{i.emoji}</div>
          <div className="mt-1 rounded px-1 font-mono text-[9px] text-ink" style={{ background: i.color }}>
            {i.name}
          </div>
        </div>
      ))}
    </div>
  );
}
