import { wholeShift, type Shift, type Downtime } from "./data";
/** The name pareto() gives to stops without a recorded machine. */
export const unknownLocation = "Неизвестно местоположение";
export const safeRatio = (a: number, b: number): number | null =>
  b > 0 ? a / b : null;
export const sum = <T>(rows: T[], get: (row: T) => number) =>
  rows.reduce((total, row) => total + get(row), 0);
export function metrics(rows: Shift[]) {
  const planned = sum(rows, (r) => r.plannedSeconds),
    operating = sum(rows, (r) => r.goodSeconds + r.slowSeconds);
  const good = sum(rows, (r) => r.goodQuantity),
    total = sum(rows, (r) => r.totalQuantity);
  return {
    count: rows.length,
    planned,
    operating,
    good,
    total,
    scrap: total - good,
    meanOee: safeRatio(
      sum(rows, (r) => r.oee),
      rows.length,
    ),
    weightedOee: safeRatio(
      sum(rows, (r) => r.oee * r.plannedSeconds),
      planned,
    ),
    availability: safeRatio(operating, planned),
    performance: safeRatio(
      total,
      sum(rows, (r) => r.idealQuantity),
    ),
    quality: safeRatio(good, total),
    goodPerHour: safeRatio(good, planned / 3600),
    plannedStops: sum(rows, (r) => r.plannedStopSeconds),
    unplannedStops: sum(rows, (r) => r.unplannedStopSeconds),
    unplannedPerHour: safeRatio(
      sum(rows, (r) => r.unplannedStopSeconds) / 60,
      planned / 3600,
    ),
  };
}
export type LossKind = "stops" | "speed" | "scrap";
/**
 * Where the planned time went, as shares of it, the biggest first: the line
 * stood still, ran below its speed, or made pieces that were thrown away.
 */
export function losses(rows: Shift[]): { kind: LossKind; share: number }[] {
  const m = metrics(rows);
  // Uploaded files may hold values over 100%; those are no loss.
  const part = (v: number | null) => Math.min(1, Math.max(0, v ?? 1));
  if (m.availability === null) return [];
  const a = part(m.availability),
    p = part(m.performance),
    q = part(m.quality);
  return [
    { kind: "stops" as const, share: 1 - a },
    { kind: "speed" as const, share: a * (1 - p) },
    { kind: "scrap" as const, share: a * p * (1 - q) },
  ].sort((x, y) => y.share - x.share);
}
export function pareto(rows: Downtime[], by: "cause" | "location" | "group") {
  const grouped = new Map<
    string,
    { name: string; minutes: number; count: number }
  >();
  for (const row of rows) {
    const name = row[by] === "-" ? unknownLocation : row[by];
    const entry = grouped.get(name) ?? { name, minutes: 0, count: 0 };
    entry.minutes += row.minutes;
    entry.count++;
    grouped.set(name, entry);
  }
  const result = [...grouped.values()].sort((a, b) => b.minutes - a.minutes);
  const total = sum(result, (r) => r.minutes);
  let running = 0;
  return result.map((row) => {
    running += row.minutes;
    return {
      ...row,
      cumulative: total ? (running / total) * 100 : 0,
      share: total ? row.minutes / total : 0,
    };
  });
}
export function diagnostics(rows: Downtime[]) {
  // A shift's total may hold several stops: it counts in minutes, not as one event.
  const events = rows.filter((r) => !wholeShift(r));
  const failures = events.filter((r) => r.group === "FAILURE");
  const unplanned = rows.filter((r) => r.type === "Unplanned");
  return {
    events: events.length,
    minutes: sum(rows, (r) => r.minutes),
    meanMinutes: safeRatio(
      sum(events, (r) => r.minutes),
      events.length,
    ),
    failures: failures.length,
    unplanned: sum(unplanned, (r) => r.minutes),
    included: sum(
      rows.filter((r) => r.type === "Planned - Included in OEE"),
      (r) => r.minutes,
    ),
    excluded: sum(
      rows.filter((r) => r.type === "Planned - Not included in OEE"),
      (r) => r.minutes,
    ),
    locations: pareto(unplanned, "location"),
    causes: pareto(unplanned, "cause"),
  };
}
