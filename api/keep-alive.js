// Private scheduled function: Vercel's scheduler is the only caller (no public URL).
// Runs a tiny query once a day so the free Supabase project never counts as idle.
// Backup for .github/workflows/keep-supabase-alive.yml, which GitHub turns off
// after 60 days without commits.
import { handleSchedule } from "@vercel/schedules";
import { sb, supabaseReady } from "./_supabase.js";

export const POST = handleSchedule(async (metadata) => {
  if (!supabaseReady()) throw new Error("Supabase URL or secret key is not configured");
  const res = await sb("visitors?select=visitor_id&limit=1");
  if (!res.ok) throw new Error(`Supabase ping failed: HTTP ${res.status}`);
  console.log(`${metadata.name} ${metadata.executionId}: Supabase ok (${res.status})`);
});
