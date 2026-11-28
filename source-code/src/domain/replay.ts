import type { Downtime } from "./data";
/** Coordinates on a factory-local calendar, not UTC instants. No timezone is inferred. */
export function localMinute(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, y, m, d, h, min] = match;
  const valueInMinutes = Date.UTC(+y, +m - 1, +d, +h, +min) / 60000;
  return new Date(valueInMinutes * 60000).toISOString().slice(0, 16) === value
    ? valueInMinutes
    : null;
}
export function replayEvents(rows: Downtime[]) {
  return rows
    .flatMap((row) => {
      const start = localMinute(row.start),
        end = localMinute(row.end);
      return start !== null && end !== null && end > start
        ? [{ row, start, end }]
        : [];
    })
    .sort((a, b) => a.start - b.start || a.row.sourceRow - b.row.sourceRow);
}
export function activeEvents(
  rows: ReturnType<typeof replayEvents>,
  minute: number,
) {
  return rows.filter((event) => event.start <= minute && minute < event.end);
}
