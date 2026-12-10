/** Awal hari (00:00 waktu server) untuk tanggal tertentu. */
export function startOfDay(d: Date = new Date()) {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  return s;
}

export function dayBounds(d: Date = new Date()) {
  const start = startOfDay(d);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

export function todayBounds() {
  return dayBounds(new Date());
}

/** "YYYY-MM-DD" -> Date pada awal hari waktu lokal server. */
export function parseLocalDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}
