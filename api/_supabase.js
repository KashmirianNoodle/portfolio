// Server-side Supabase REST calls with the secret key. Never imported by the browser.
const url = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabaseReady = () => Boolean(url() && key());

export function sb(path, { headers = {}, ...init } = {}) {
  const k = key();
  return fetch(`${url()}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: k,
      // New-style secret keys (sb_secret_…) go in apikey only; legacy service_role JWTs also as Bearer.
      ...(k.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${k}` }),
      "Content-Type": "application/json",
      ...headers,
    },
    signal: AbortSignal.timeout(5000),
  });
}
