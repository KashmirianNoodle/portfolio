import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { localPlace } from "../../lib/geoTz";

/*
 * Realtime layer built on Supabase Realtime presence + broadcast.
 * No tables are involved. Each tab shares only: a random id and name, a color,
 * the section it is looking at, and the city of its time zone.
 */

const LiveContext = createContext({
  me: null,
  peers: [],
  connected: false,
  feed: [],
  send: () => {},
  subscribe: () => () => {},
  setSection: () => {},
  log: () => {},
  emitLocal: () => {},
});

const COLORS = ["#ff5a1f", "#3ee08f", "#f7c948", "#7aa2ff", "#ff7ab6", "#b48cff", "#4fd1c5"];
const FEED_MAX = 40;

function makeMe() {
  const id = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
  const place = localPlace();
  return {
    id,
    name: `guest-${id.replace(/-/g, "").slice(0, 4)}`,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    city: place.city,
    lat: place.lat,
    lon: place.lon,
  };
}

export function LiveProvider({ children }) {
  const location = useLocation();
  const me = useMemo(makeMe, []);
  const [peers, setPeers] = useState([]);
  const [connected, setConnected] = useState(false);
  const [feed, setFeed] = useState([]);
  const channelRef = useRef(null);
  const subscribedRef = useRef(false);
  const listeners = useRef(new Map());
  const stateRef = useRef({ page: location.pathname, section: "top" });
  const [section, setSectionState] = useState("top"); // for the nav highlight
  const seenRef = useRef(new Set());
  const [attempt, setAttempt] = useState(0); // bumping it rebuilds the channel
  const failuresRef = useRef(0);

  const log = useCallback((entry) => {
    setFeed((f) => [{ key: `${Date.now()}-${Math.random()}`, at: Date.now(), ...entry }, ...f].slice(0, FEED_MAX));
  }, []);

  const emit = (event, payload) => listeners.current.get(event)?.forEach((fn) => fn(payload));
  // Deliver an event to this tab's own listeners (broadcasts are not echoed back).
  const emitLocal = useCallback((event, payload) => listeners.current.get(event)?.forEach((fn) => fn(payload)), []);

  const track = useCallback(() => {
    if (!subscribedRef.current) return;
    channelRef.current?.track({
      name: me.name, color: me.color, city: me.city, lat: me.lat, lon: me.lon,
      page: stateRef.current.page, section: stateRef.current.section, since: Date.now(),
    });
  }, [me]);

  useEffect(() => {
    if (!import.meta.env.VITE_SUPABASE_URL) return;
    let disposed = false;
    let retryTimer = null;

    const channel = supabase.channel("portfolio-live-v2", {
      config: { presence: { key: me.id }, broadcast: { self: false } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setPeers(Object.entries(state).map(([id, metas]) => ({ id, ...metas[metas.length - 1] })));
      })
      .on("presence", { event: "join" }, ({ key, newPresences }) => {
        if (key === me.id || seenRef.current.has(key)) return;
        seenRef.current.add(key);
        const p = newPresences[0] ?? {};
        log({ type: "join", name: p.name, color: p.color, text: `joined from ${p.city ?? "somewhere"}` });
      })
      .on("presence", { event: "leave" }, ({ key, leftPresences }) => {
        if (key === me.id) return;
        // A leave can be followed by a re-join on reconnect; only log if still gone shortly after.
        setTimeout(() => {
          if (channel.presenceState()[key]) return;
          seenRef.current.delete(key);
          const p = leftPresences[0] ?? {};
          log({ type: "leave", name: p.name, color: p.color, text: "left" });
        }, 4000);
      })
      .on("broadcast", { event: "cursor" }, ({ payload }) => emit("cursor", payload))
      .on("broadcast", { event: "packet" }, ({ payload }) => emit("packet", payload))
      .on("broadcast", { event: "design" }, ({ payload }) => emit("design", payload))
      .subscribe((status) => {
        if (disposed) return; // our own cleanup closing the channel
        if (status === "SUBSCRIBED") {
          failuresRef.current = 0;
          subscribedRef.current = true;
          setConnected(true);
          track();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          subscribedRef.current = false;
          setConnected(false);
          // Never give up for good: rebuild the channel after 2s, 4s, 8s… capped at 30s.
          if (!retryTimer) {
            const delay = Math.min(30000, 2000 * 2 ** failuresRef.current++);
            retryTimer = setTimeout(() => setAttempt((a) => a + 1), delay);
          }
        }
      });

    channelRef.current = channel;
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      subscribedRef.current = false;
      supabase.removeChannel(channel);
      // removeChannel only drops the channel from the client's list once the server
      // confirms (never, if we're offline), and supabase.channel() hands back any
      // listed channel with the same name. Drop it now so a rebuild gets a fresh one.
      supabase.realtime._remove?.(channel);
    };
  }, [me, log, track, attempt]);

  // Coming back to the tab or getting the network back: reconnect now instead of waiting.
  useEffect(() => {
    const revive = () => {
      if (document.visibilityState !== "visible" || subscribedRef.current) return;
      failuresRef.current = 0;
      setAttempt((a) => a + 1);
    };
    document.addEventListener("visibilitychange", revive);
    window.addEventListener("online", revive);
    return () => {
      document.removeEventListener("visibilitychange", revive);
      window.removeEventListener("online", revive);
    };
  }, []);

  useEffect(() => {
    stateRef.current.page = location.pathname;
    track();
  }, [location.pathname, track]);

  const setSection = useCallback(
    (section) => {
      if (stateRef.current.section === section) return;
      stateRef.current.section = section;
      setSectionState(section);
      track();
    },
    [track]
  );

  const send = useCallback(
    (event, payload) => {
      if (!subscribedRef.current) return;
      channelRef.current?.send({ type: "broadcast", event, payload: { ...payload, id: me.id, color: me.color, name: me.name } });
    },
    [me]
  );

  const subscribe = useCallback((event, fn) => {
    if (!listeners.current.has(event)) listeners.current.set(event, new Set());
    listeners.current.get(event).add(fn);
    return () => listeners.current.get(event)?.delete(fn);
  }, []);

  const value = useMemo(
    () => ({ me, peers, connected, feed, send, subscribe, section, setSection, log, emitLocal }),
    [me, peers, connected, feed, send, subscribe, section, setSection, log, emitLocal]
  );
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export const useLive = () => useContext(LiveContext);
