import { describe, expect, it } from "vitest";
import { parseDowntime, parseOee } from "./data";
import {
  appendRows,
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

describe("adding typed shifts to a factory's data", () => {
  const existing =
    "Note,shiftDate,OEE,Availability,Performance,Quality,Sumof goodProductionTimeSec,Sum of slowProductionTimeSec,Sumof plannedTime,Sumof idealProductionQuantity,Sum of plannedStopsTimeSec,Sum of unplannedStopsTimeSec,Sum of goodQty,Sum of totalQty\r\n" +
    "first,12/9/2026,0.9,1,0.9,1,28800,0,28800,201600,0,0,181440,181440\r\n";

  it("keeps the old rows and column order", () => {
    const merged = appendRows(existing, "oee", shiftsCsv([rubin]));
    expect(merged.startsWith(existing)).toBe(true);
    const rows = parseOee(merged).data;
    expect(rows.map((r) => r.date)).toEqual(["2026-12-09", "2026-12-10"]);
    expect(rows[1].totalQuantity).toBe(182088);
  });

  it("refuses a date the factory already has", () => {
    expect(() =>
      appendRows(existing, "oee", shiftsCsv([{ ...rubin, date: "2026-12-09" }])),
    ).toThrow(/вече има/);
  });
});
