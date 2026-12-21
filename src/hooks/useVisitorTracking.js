import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { getVisitorMeta } from "../lib/geo.js";
import { getVisitorId } from "../lib/visitorId.js";
import { parseTimestamp } from "../lib/time.js";

const ACTIVE_WINDOW = 5 * 60 * 1000;
const HEARTBEAT_MS = 15000;

const getDeviceInfo = () => {
  const ua = navigator.userAgent;
  const isTablet = /tablet|ipad/i.test(ua);
  const isMobile = /mobile/i.test(ua);
  const device = isTablet ? "Tablet" : isMobile ? "Mobile" : "Desktop";

  let browser = "Unknown";
  if (/firefox/i.test(ua)) browser = "Firefox";
  else if (/edg/i.test(ua)) browser = "Edge";
  else if (/opera|opr/i.test(ua)) browser = "Opera";
  else if (/chrome/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua)) browser = "Safari";

  let os = "Unknown";
  if (/windows/i.test(ua)) os = "Windows";
  else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/mac os/i.test(ua)) os = "macOS";
  else if (/linux/i.test(ua)) os = "Linux";

  return { device, browser, os };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Records this visit in the `visitors` table.
 *
 * The row is written as soon as the page loads (geo lookup happens afterwards and
 * only fills in location), so short visits are still counted. Failed writes are
 * retried, and the heartbeat re-creates the row if it is missing.
 */
export const useVisitorTracking = () => {
  const { pathname } = useLocation();
  const idRef = useRef(null);
  const readyRef = useRef(null); // Promise<boolean> for the first successful write
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    const visitor_id = getVisitorId();
    idRef.current = visitor_id;
    const { device, browser, os } = getDeviceInfo();

    const baseRow = () => ({
      visitor_id,
      device,
      browser,
      os,
      page: pathRef.current,
      referrer: document.referrer || "Direct",
      screen: `${window.screen.width}x${window.screen.height}`,
      last_seen: new Date().toISOString(),
    });

    // Insert the row if it doesn't exist (first_seen only set here), then refresh it.
    const ensureRow = async () => {
      for (let attempt = 0; attempt < 4; attempt++) {
        const now = new Date().toISOString();
        const { error: insertError } = await supabase.from("visitors").upsert(
          {
            ...baseRow(),
            first_seen: now,
            country: "Unknown",
            city: "Unknown",
            region: "Unknown",
            ip: "Unknown",
            org: "Unknown",
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown",
          },
          { onConflict: "visitor_id", ignoreDuplicates: true }
        );
        if (!insertError) {
          const { error: updateError } = await supabase.from("visitors").update(baseRow()).eq("visitor_id", visitor_id);
          if (!updateError) return true;
          console.warn("Visitor update failed:", updateError.message);
        } else {
          console.warn("Visitor insert failed:", insertError.message);
        }
        await sleep(1000 * 2 ** attempt);
      }
      return false;
    };

    readyRef.current = ensureRow();

    // Fill in location once known; never blocks the visit from being recorded.
    readyRef.current.then(async (ok) => {
      if (!ok) return;
      const meta = await getVisitorMeta();
      if (meta.country === "Unknown" && meta.ip === "Unknown") return;
      const { error } = await supabase.from("visitors").update(meta).eq("visitor_id", visitor_id);
      if (error) console.warn("Visitor geo update failed:", error.message);
    });

    const heartbeat = async () => {
      if (document.visibilityState !== "visible") return;
      const ok = await readyRef.current;
      const { error, count } = await supabase
        .from("visitors")
        .update({ last_seen: new Date().toISOString(), page: pathRef.current }, { count: "exact" })
        .eq("visitor_id", visitor_id);
      // Row missing (e.g. first write never landed) or the write failed: recreate it.
      if (error || !ok || count === 0) readyRef.current = ensureRow();
    };

    const interval = setInterval(heartbeat, HEARTBEAT_MS);
    const onVisible = () => document.visibilityState === "visible" && heartbeat();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Record page changes straight away instead of waiting for the next heartbeat.
  useEffect(() => {
    if (!idRef.current || !readyRef.current) return;
    readyRef.current.then((ok) => {
      if (!ok) return;
      supabase
        .from("visitors")
        .update({ page: pathname, last_seen: new Date().toISOString() })
        .eq("visitor_id", idRef.current)
        .then(({ error }) => error && console.warn("Visitor page update failed:", error.message));
    });
  }, [pathname]);
};

/** Live list of visitors, for admin views only (reads the whole table). */
export const useVisitorList = () => {
  const [visitors, setVisitors] = useState([]);
  const [allVisitors, setAllVisitors] = useState([]);

  useEffect(() => {
    const fetchVisitors = async () => {
      const { data } = await supabase.from("visitors").select("*").order("last_seen", { ascending: false });
      if (!data) return;
      const now = Date.now();
      setAllVisitors(data);
      setVisitors(data.filter((v) => now - parseTimestamp(v.last_seen) < ACTIVE_WINDOW));
    };
    fetchVisitors();
    const channel = supabase
      .channel("visitors-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "visitors" }, fetchVisitors)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, []);

  return { visitors, allVisitors };
};
