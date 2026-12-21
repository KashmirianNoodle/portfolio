// Private scheduled function: Vercel's scheduler is the only caller (no public URL).
// Runs a tiny query once a day so the free Supabase project never counts as idle.
// Backup for .github/workflows/keep-supabase-alive.yml, which GitHub turns off
// after 60 days without commits.
import { handleSchedule } from "@vercel/schedules";

export const POST = handleSchedule(async (metadata) => {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase URL or anon key is not configured");

  const res = await fetch(`${url}/rest/v1/visitors?select=visitor_id&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Supabase ping failed: HTTP ${res.status}`);
  console.log(`${metadata.name} ${metadata.executionId}: Supabase ok (${res.status})`);
});
