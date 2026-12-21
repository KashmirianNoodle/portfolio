// Parse a Postgres timestamp as UTC.
// A `timestamp without time zone` column comes back without a "Z", and
// `new Date()` would read it as local time (5h30m off in IST), so visitors
// would drop out of the "active" window or never appear in it.
export const parseTimestamp = (value) => {
  if (!value) return NaN;
  const s = String(value);
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  return new Date(hasZone ? s : `${s.replace(" ", "T")}Z`).getTime();
};
