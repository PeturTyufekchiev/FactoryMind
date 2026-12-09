import { describe, expect, it } from "vitest";
import { weeklySummary } from "./weekly-summary";
import type { Downtime, Shift } from "./data";

const shift = (date: string, oee: number, good: number) =>
  ({
    date,
    oee,
    availability: 1,
    performance: 1,
    quality: 1,
    goodSeconds: 100,
    slowSeconds: 0,
    plannedSeconds: 100,
    idealQuantity: good,
    plannedStopSeconds: 0,
    unplannedStopSeconds: 0,
    goodQuantity: good,
    totalQuantity: good,
    sourceRow: 1,
  }) as Shift;

const stop = (date: string, cause: string, minutes: number) =>
  ({ date, cause, minutes, type: "Unplanned", location: "Пещ", group: "FAILURE" }) as Downtime;

describe("weekly summary", () => {
  it("compares the newest seven days with the seven before", () => {
    const summary = weeklySummary(
      [shift("2026-03-01", 0.5, 100), shift("2026-03-09", 0.7, 150), shift("2026-03-14", 0.7, 150)],
      [stop("2026-03-10", "Задръстване", 40), stop("2026-03-12", "Задръстване", 20), stop("2026-03-01", "Друго", 99)],
    )!;
    expect(summary.from).toBe("2026-03-08");
    expect(summary.to).toBe("2026-03-14");
    expect(summary.shifts).toBe(2);
    expect(summary.oeeChange).toBeCloseTo(0.2);
    expect(summary.goodChange).toBe(200);
    expect(summary.unplannedMinutes).toBe(60);
    expect(summary.topCause?.name).toBe("Задръстване");
  });

  it("has nothing to say without shifts", () => {
    expect(weeklySummary([], [])).toBeNull();
  });
});
