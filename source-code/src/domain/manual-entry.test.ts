import { describe, expect, it } from "vitest";
import { parseDowntime, parseOee } from "./data";
import {
  emptyShift,
  emptyStop,
  evaluateShift,
  evaluateStop,
  shiftsCsv,
  stopsCsv,
  type ManualShift,
} from "./manual-entry";

const rubin: ManualShift = {
  ...emptyShift(),
  date: "2026-12-10",
  plannedMinutes: 480,
  speed: 420,
  total: 182088,
  good: null,
};

describe("manual entry", () => {
  it("turns a typed shift into a file the importer accepts", () => {
    const parsed = parseOee(shiftsCsv([rubin]));
    expect(parsed.data).toHaveLength(1);
    const s = parsed.data[0];
    expect(s.date).toBe("2026-12-10");
    expect(s.idealQuantity).toBe(201600);
    expect(s.performance).toBeCloseTo(0.903214, 5);
    expect(s.availability).toBe(1);
    expect(parsed.report.issues.filter((i) => i.severity === "error")).toEqual([]);
  });

  it("counts stops against availability, not performance", () => {
    const v = evaluateShift({ ...rubin, unplannedStopMinutes: 45 }).values!;
    expect(v.availability).toBeCloseTo(435 / 480, 6);
    expect(v.idealQuantity).toBe(420 * 435);
  });

  it("rejects impossible values with a message on the field", () => {
    const r = evaluateShift({ ...rubin, good: 200000, unplannedStopMinutes: 500 });
    expect(r.values).toBeUndefined();
    expect(r.errors.good).toMatch(/Годните/);
    expect(r.errors.unplannedStopMinutes).toBeTruthy();
  });

  it("warns when output is above what the speed allows", () => {
    expect(evaluateShift({ ...rubin, total: 250000 }).warnings.total).toBeTruthy();
  });

  it("turns a stop past midnight into a file the importer accepts", () => {
    const stop = {
      ...emptyStop("Буркан"),
      machine: "IS автомат 301",
      date: "2026-12-10",
      startTime: "23:50",
      endTime: "00:05",
      cause: "Смяна на калъп, ред 2",
    };
    expect(evaluateStop(stop).minutes).toBe(15);
    const parsed = parseDowntime(stopsCsv([stop]));
    expect(parsed.data[0].minutes).toBe(15);
    expect(parsed.data[0].end).toBe("2026-12-11T00:05");
    expect(parsed.data[0].cause).toBe("Смяна на калъп, ред 2");
  });
});
