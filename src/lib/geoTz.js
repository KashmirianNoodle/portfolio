// Rough location from the browser's time zone (no IP lookup, no permission prompt).
// Known zones map to their city; anything else falls back to the UTC offset.

const ZONES = {
  "Asia/Kolkata": [22.6, 88.4], "Asia/Calcutta": [22.6, 88.4], "Asia/Karachi": [24.9, 67.0],
  "Asia/Dubai": [25.2, 55.3], "Asia/Riyadh": [24.7, 46.7], "Asia/Tehran": [35.7, 51.4],
  "Asia/Dhaka": [23.8, 90.4], "Asia/Kathmandu": [27.7, 85.3], "Asia/Colombo": [6.9, 79.9],
  "Asia/Bangkok": [13.8, 100.5], "Asia/Jakarta": [-6.2, 106.8], "Asia/Singapore": [1.35, 103.8],
  "Asia/Kuala_Lumpur": [3.1, 101.7], "Asia/Manila": [14.6, 121.0], "Asia/Ho_Chi_Minh": [10.8, 106.7],
  "Asia/Shanghai": [31.2, 121.5], "Asia/Hong_Kong": [22.3, 114.2], "Asia/Taipei": [25.0, 121.5],
  "Asia/Seoul": [37.6, 127.0], "Asia/Tokyo": [35.7, 139.7], "Asia/Jerusalem": [31.8, 35.2],
  "Asia/Almaty": [43.2, 76.9], "Asia/Tashkent": [41.3, 69.2], "Asia/Kabul": [34.5, 69.2],
  "Europe/London": [51.5, -0.1], "Europe/Dublin": [53.3, -6.3], "Europe/Lisbon": [38.7, -9.1],
  "Europe/Madrid": [40.4, -3.7], "Europe/Paris": [48.9, 2.35], "Europe/Brussels": [50.8, 4.35],
  "Europe/Amsterdam": [52.4, 4.9], "Europe/Berlin": [52.5, 13.4], "Europe/Zurich": [47.4, 8.5],
  "Europe/Rome": [41.9, 12.5], "Europe/Vienna": [48.2, 16.4], "Europe/Prague": [50.1, 14.4],
  "Europe/Warsaw": [52.2, 21.0], "Europe/Stockholm": [59.3, 18.1], "Europe/Oslo": [59.9, 10.75],
  "Europe/Copenhagen": [55.7, 12.6], "Europe/Helsinki": [60.2, 24.9], "Europe/Athens": [37.98, 23.7],
  "Europe/Istanbul": [41.0, 29.0], "Europe/Kiev": [50.45, 30.5], "Europe/Kyiv": [50.45, 30.5],
  "Europe/Bucharest": [44.4, 26.1], "Europe/Moscow": [55.75, 37.6],
  "Africa/Cairo": [30.0, 31.2], "Africa/Lagos": [6.5, 3.4], "Africa/Nairobi": [-1.3, 36.8],
  "Africa/Johannesburg": [-26.2, 28.0], "Africa/Casablanca": [33.6, -7.6], "Africa/Accra": [5.6, -0.2],
  "America/New_York": [40.7, -74.0], "America/Toronto": [43.65, -79.4], "America/Chicago": [41.9, -87.6],
  "America/Denver": [39.7, -105.0], "America/Phoenix": [33.45, -112.1], "America/Los_Angeles": [34.05, -118.2],
  "America/Vancouver": [49.3, -123.1], "America/Anchorage": [61.2, -149.9], "America/Mexico_City": [19.4, -99.1],
  "America/Bogota": [4.7, -74.1], "America/Lima": [-12.05, -77.0], "America/Santiago": [-33.45, -70.7],
  "America/Sao_Paulo": [-23.55, -46.6], "America/Argentina/Buenos_Aires": [-34.6, -58.4],
  "America/Halifax": [44.65, -63.6], "Pacific/Honolulu": [21.3, -157.9],
  "Australia/Sydney": [-33.9, 151.2], "Australia/Melbourne": [-37.8, 145.0], "Australia/Brisbane": [-27.5, 153.0],
  "Australia/Perth": [-31.95, 115.9], "Pacific/Auckland": [-36.85, 174.8],
};

export function localPlace() {
  let tz = "UTC";
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch { /* ignore */ }
  const ALIAS = { Calcutta: "Kolkata", Kiev: "Kyiv", Saigon: "Ho Chi Minh" };
  const raw = tz.split("/").pop().replace(/_/g, " ");
  const city = ALIAS[raw] ?? raw;
  if (ZONES[tz]) {
    const [lat, lon] = ZONES[tz];
    return { tz, city, lat, lon };
  }
  const offsetHours = -new Date().getTimezoneOffset() / 60;
  return { tz, city, lat: 20, lon: Math.max(-170, Math.min(170, offsetHours * 15)) };
}
