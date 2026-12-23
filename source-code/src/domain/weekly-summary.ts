import type { Downtime, Shift } from "./data";
import { metrics, pareto, unknownLocation } from "./analytics";

const DAY = 86_400_000;

function day(value: string) {
  return Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
}

/**
 * The last seven days of the loaded data against the seven days before them.
 * "Last" means the newest date in the data, not today, so older datasets still
 * get a summary; the Monday letter names the last day itself. Reuses the standard indicators; nothing new is calculated.
 */
export function weeklySummary(
  shifts: readonly Shift[],
  stops: readonly Downtime[],
  lastDay?: string,
) {
  const dates = shifts.map((s) => day(s.date)).filter(Number.isFinite);
  if (!dates.length) return null;
  const end = lastDay ? day(lastDay) : Math.max(...dates);
  const weekStart = end - 6 * DAY,
    previousStart = end - 13 * DAY;
  const inRange = (value: string, from: number, to: number) => {
    const d = day(value);
    return d >= from && d <= to;
  };
  const week = shifts.filter((s) => inRange(s.date, weekStart, end));
  const previous = shifts.filter((s) => inRange(s.date, previousStart, weekStart - DAY));
  const weekStops = stops.filter(
    (s) => s.type === "Unplanned" && inRange(s.date, weekStart, end),
  );
  const now = metrics(week),
    before = metrics(previous);
  const topCause = pareto(weekStops, "cause")[0] ?? null;
  const topLocation =
    pareto(weekStops, "location").find((l) => l.name !== unknownLocation) ?? null;
  return {
    from: new Date(weekStart).toISOString().slice(0, 10),
    to: new Date(end).toISOString().slice(0, 10),
    shifts: now.count,
    oee: now.meanOee,
    oeeChange:
      now.meanOee !== null && before.meanOee !== null && before.count
        ? now.meanOee - before.meanOee
        : null,
    good: now.good,
    goodChange: before.count ? now.good - before.good : null,
    unplannedMinutes: weekStops.reduce((total, s) => total + s.minutes, 0),
    topCause,
    topLocation,
  };
}
