import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { getVisitorId } from "../lib/visitorId.js";

const HEARTBEAT_MS = 30000; // the dashboard counts anyone seen in the last 5 minutes as active

// Automated browsers announce themselves; the server labels them as bots.
const isAutomated = () =>
  navigator.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent);

const send = (body) =>
  fetch("/api/visit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Records this visit through /api/visit (the server writes to Supabase, fills in
 * location from Vercel's headers, labels bots and ignores non-production deployments).
 * The first write is retried; heartbeats keep the visitor "active" while the tab is visible.
 */
export const useVisitorTracking = () => {
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  const startedRef = useRef(false);
  const sentPathRef = useRef(pathname); // the hello already carries the first page
  pathRef.current = pathname;

  useEffect(() => {
    const visitor_id = getVisitorId();
    startedRef.current = true;

    (async () => {
      const hello = {
        kind: "hello",
        visitor_id,
        page: pathRef.current,
        referrer: document.referrer || "Direct",
        screen: `${window.screen.width}x${window.screen.height}`,
        automated: isAutomated(),
      };
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const r = await send(hello);
          if (r.ok || r.status < 500) return; // 4xx won't get better by retrying
        } catch {
          /* network blip: retry */
        }
        await sleep(1000 * 2 ** attempt);
      }
    })();

    const beat = () => {
      if (document.visibilityState !== "visible") return;
      send({ kind: "beat", visitor_id, page: pathRef.current }).catch(() => {});
    };
    const interval = setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", beat);
    };
  }, []);

  // Record page changes straight away instead of waiting for the next heartbeat.
  useEffect(() => {
    if (!startedRef.current || sentPathRef.current === pathname) return;
    sentPathRef.current = pathname;
    send({ kind: "beat", visitor_id: getVisitorId(), page: pathname }).catch(() => {});
  }, [pathname]);
};
