import { useCallback, useEffect, useState } from "react";
import { parseTimestamp } from "../lib/time";

const ACTIVE_WINDOW = 5 * 60 * 1000;
const REFRESH_MS = 15000;
const KEY_STORE = "dashboard-key"; // this tab only; closing it logs you out

const known = (v) => v && v !== "Unknown";

/*
 * Admin dashboard. Data comes from /api/dashboard, which checks the key on the
 * server (DASHBOARD_KEY) and reads Supabase with the secret key. Nothing here
 * talks to the database directly, and the key is not in the site's JavaScript.
 */
export default function Dashboard() {
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY_STORE) || "");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [rows, setRows] = useState(null);
  const [updated, setUpdated] = useState(null);
  const [activeTab, setActiveTab] = useState("active");
  const [now, setNow] = useState(Date.now());

  const load = useCallback(
    async (k) => {
      try {
        const r = await fetch("/api/dashboard", { headers: { Authorization: `Bearer ${k}` }, cache: "no-store" });
        const data = await r.json().catch(() => ({}));
        if (r.status === 401 || r.status === 429) {
          sessionStorage.removeItem(KEY_STORE);
          setKey("");
          setRows(null);
          setError(data.error || "Wrong key.");
          return;
        }
        if (!r.ok) {
          setError(data.error || `Could not load (HTTP ${r.status}).`);
          return;
        }
        sessionStorage.setItem(KEY_STORE, k);
        setError("");
        setRows(data.visitors);
        setUpdated(Date.now());
        setNow(Date.now());
      } catch {
        setError("Network error. Retrying…");
      }
    },
    []
  );

  useEffect(() => {
    if (!key) return;
    load(key);
    const t = setInterval(() => document.visibilityState === "visible" && load(key), REFRESH_MS);
    return () => clearInterval(t);
  }, [key, load]);

  if (!key || rows === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-white font-mono p-6">
        {key && !error ? (
          <p className="text-gray-400">Loading…</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (input.trim()) setKey(input.trim());
            }}
            className="w-full max-w-sm space-y-3"
          >
            <h1 className="text-lg font-bold">Visitor dashboard</h1>
            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Dashboard key"
              className="w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 outline-none focus:border-green-500"
            />
            <button className="w-full rounded-lg bg-green-500 py-2 font-bold text-black">Open</button>
            {error && <p className="text-sm text-red-400">{error}</p>}
          </form>
        )}
      </div>
    );
  }

  const allVisitors = rows;
  const visitors = rows.filter((v) => now - parseTimestamp(v.last_seen) < ACTIVE_WINDOW);
  const today = rows.filter((v) => now - parseTimestamp(v.first_seen) < 86_400_000);

  const countBy = (arr, key) =>
    arr.reduce((acc, v) => {
      const val = v[key] || "Unknown";
      acc[val] = (acc[val] || 0) + 1;
      return acc;
    }, {});

  const topEntries = (obj, n = 6) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);

  const countryStats = countBy(allVisitors, "country");
  const browserStats = countBy(allVisitors, "browser");
  const deviceStats = countBy(allVisitors, "device");
  const osStats = countBy(allVisitors, "os");
  const pageStats = countBy(allVisitors, "page");
  const referrerStats = countBy(
    allVisitors.map((v) => {
      try {
        return { ref: known(v.referrer) && v.referrer !== "Direct" ? new URL(v.referrer).hostname : "Direct" };
      } catch {
        return { ref: v.referrer || "Direct" };
      }
    }),
    "ref"
  );

  const StatBar = ({ label, count, max }) => (
    <div className="mb-1">
      <div className="flex justify-between text-xs mb-0.5">
        <span className="text-gray-300 truncate pr-2">{label}</span>
        <span className="text-gray-400">{count}</span>
      </div>
      <div className="h-1.5 bg-gray-800 rounded">
        <div className="h-1.5 bg-green-500 rounded" style={{ width: `${(count / max) * 100}%` }} />
      </div>
    </div>
  );

  const MetricCard = ({ title, entries, note }) => {
    const max = entries[0]?.[1] || 1;
    return (
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <h3 className="text-sm font-semibold text-gray-400 mb-1 uppercase tracking-wide">{title}</h3>
        {note && <p className="text-[10px] text-gray-500 mb-2">{note}</p>}
        {entries.map(([label, count]) => (
          <StatBar key={label} label={label} count={count} max={max} />
        ))}
      </div>
    );
  };

  const tableData = activeTab === "active" ? visitors : allVisitors;
  const place = (v) => [v.city, v.country].filter(known).join(", ") || "Unknown";

  return (
    <div className="min-h-screen bg-black text-white p-6 font-mono">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">📊 Visitor Dashboard</h1>
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <span>
            {error ? <span className="text-amber-400">{error}</span> : <>updated {updated ? new Date(updated).toLocaleTimeString() : "—"} · every 15s</>}
          </span>
          <button
            onClick={() => {
              sessionStorage.removeItem(KEY_STORE);
              setKey("");
              setRows(null);
              setInput("");
            }}
            className="rounded border border-gray-700 px-2 py-1 hover:border-gray-500"
          >
            Lock
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: "🟢 Active now (last 5 min)", value: visitors.length },
          { label: "🆕 New in last 24h", value: today.length },
          { label: "👥 Total visitors", value: allVisitors.length },
          // "Unknown" is missing data, not a country.
          { label: "🌍 Countries", value: Object.keys(countryStats).filter(known).length },
        ].map(({ label, value }) => (
          <div key={label} className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-center">
            <div className="text-3xl font-bold text-green-400">{value}</div>
            <div className="text-xs text-gray-400 mt-1">{label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <MetricCard title="Top countries" entries={topEntries(countryStats)} />
        <MetricCard title="Last page" note="where each visitor was last seen, not page views" entries={topEntries(pageStats)} />
        <MetricCard title="Referrers" entries={topEntries(referrerStats)} />
        <MetricCard title="Browsers" entries={topEntries(browserStats)} />
        <MetricCard title="Devices" entries={topEntries(deviceStats)} />
        <MetricCard title="OS" entries={topEntries(osStats)} />
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex gap-4 mb-4">
          {["active", "all"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`text-sm px-3 py-1 rounded-full border ${activeTab === tab ? "bg-green-500 border-green-500 text-black font-bold" : "border-gray-700 text-gray-400"}`}
            >
              {tab === "active" ? `🟢 Active (${visitors.length})` : `📋 All (${allVisitors.length})`}
            </button>
          ))}
        </div>

        {tableData.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">
            {activeTab === "active" ? "Nobody on the site right now." : "No visitors recorded yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 border-b border-gray-800">
                  {["ID", "IP", "Location", "Time zone", "Browser", "OS", "Device", "Screen", "Page", "Referrer", "First seen", "Last seen"].map((h) => (
                    <th key={h} className="text-left p-2 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableData.map((v) => (
                  <tr key={v.visitor_id} className="border-b border-gray-900 hover:bg-gray-800">
                    <td className="p-2 text-green-400">{v.visitor_id?.slice(0, 8)}</td>
                    <td className="p-2">{v.ip}</td>
                    <td className="p-2 whitespace-nowrap">{place(v)}</td>
                    <td className="p-2">{v.timezone}</td>
                    <td className="p-2">{v.browser}</td>
                    <td className="p-2">{v.os}</td>
                    <td className="p-2">{v.device}</td>
                    <td className="p-2">{v.screen}</td>
                    <td className="p-2">{v.page}</td>
                    <td className="p-2 max-w-[140px] truncate" title={v.referrer}>{v.referrer}</td>
                    <td className="p-2 whitespace-nowrap">{new Date(parseTimestamp(v.first_seen)).toLocaleString()}</td>
                    <td className="p-2 whitespace-nowrap">{new Date(parseTimestamp(v.last_seen)).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
