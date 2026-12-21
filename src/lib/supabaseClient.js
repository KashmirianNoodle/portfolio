import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  // Send the realtime heartbeat from a Web Worker (inline, built into supabase-js):
  // background tabs throttle normal timers, the server then misses heartbeats and
  // drops the connection, which is what left the status bar stuck on "connecting".
  realtime: { worker: true },
});
