// Server-local DATETIME strings ("2026-11-17 08:00:00") shown the way DESIGN.md §12 asks:
// "Mon 17 Nov 2026, 08:00–10:00" as text, with the machine value in <time datetime>.
// Parsed by hand so no Date/locale/timezone surprises; the weekday needs one UTC Date.
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(value));
  if (!m) return null;
  const dow = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`).getUTCDay();
  return { year: m[1], month: Number(m[2]), day: m[3], hh: m[4], mm: m[5], dow };
}

// "2026-11-17 08:00:00" -> "17 Nov 2026, 08:00" (or "Tue 17 Nov 2026", or date only)
export function when(value, { weekday = false, dateOnly = false } = {}) {
  const p = parts(value);
  if (!p) return String(value);
  const date = `${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
  const head = weekday ? `${DAYS[p.dow]} ${date}` : date;
  return dateOnly || !p.hh ? head : `${head}, ${p.hh}:${p.mm}`;
}

// A pickup window: "Tue 17 Nov 2026, 08:00–10:00"
export function slotWindow(date, start, end) {
  return `${when(date, { weekday: true, dateOnly: true })}, ${String(start).slice(0, 5)}–${String(end).slice(0, 5)}`;
}

// The <time datetime> value for a DATETIME string.
export const iso = (value) => String(value).replace(" ", "T");
