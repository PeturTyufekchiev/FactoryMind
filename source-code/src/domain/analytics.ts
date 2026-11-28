import type { Shift, Downtime } from "./data";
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
export function pareto(rows: Downtime[], by: "cause" | "location" | "group") {
  const grouped = new Map<
    string,
    { name: string; minutes: number; count: number }
  >();
  for (const row of rows) {
    const name = row[by] === "-" ? "Неизвестно местоположение" : row[by];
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
  const failures = rows.filter((r) => r.group === "FAILURE");
  const unplanned = rows.filter((r) => r.type === "Unplanned");
  return {
    events: rows.length,
    minutes: sum(rows, (r) => r.minutes),
    meanMinutes: safeRatio(
      sum(rows, (r) => r.minutes),
      rows.length,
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
