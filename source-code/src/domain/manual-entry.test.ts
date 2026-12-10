import { describe, expect, it } from "vitest";
import { parseDowntime, parseOee } from "./data";
import {
  appendRows,
  mergeRows,
  savedShifts,
  newPeriods,
  periodFiles,
  parsePastedShifts,
  shiftsAlreadyOn,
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
    expect(merged.split("\r\n")[1]).toBe(
      "first,12/9/2026,0.9,1,0.9,1,28800,0,28800,201600,0,0,181440,181440,",
    );
    const rows = parseOee(merged).data;
    expect(rows.map((r) => r.date)).toEqual(["2026-12-09", "2026-12-10"]);
    expect(rows[1].totalQuantity).toBe(182088);
  });

  it("accepts another shift on the same date but not the same shift twice", () => {
    const other = { ...rubin, date: "2026-12-09", total: 170000 };
    expect(parseOee(appendRows(existing, "oee", shiftsCsv([other]))).data).toHaveLength(2);
    const twin = { ...rubin, date: "2026-12-09", total: 181440, good: 181440 };
    const twin2 = { ...twin, total: 175000, good: 175000 };
    const once = mergeRows(existing, "oee", shiftsCsv([twin2]));
    const again = mergeRows(once.text, "oee", shiftsCsv([twin2]));
    expect([once.added, again.added, again.skipped]).toEqual([1, 0, 1]);
    expect(again.text).toBe(once.text);
    expect(shiftsAlreadyOn(existing, ["2026-12-09"]).get("2026-12-09")).toBe(1);
  });
});

describe("shift names and pasted rows", () => {
  it("needs A, B or C when a date has several shifts", () => {
    const a = { ...rubin, shift: "A" as const };
    expect(() => shiftsCsv([a, { ...rubin, shift: "" as const }])).toThrow(/A, B или C/);
    expect(() => shiftsCsv([a, { ...a, id: "x", total: 1 }])).toThrow(/вече е въведена/);
    expect(parseOee(shiftsCsv([a, { ...rubin, shift: "B" as const }])).data).toHaveLength(2);
  });

  it("moves A to B on the same day and C to the next day", () => {
    const b = emptyShift({ ...rubin, shift: "A" });
    expect([b.date, b.shift]).toEqual(["2026-12-10", "B"]);
    const next = emptyShift({ ...rubin, shift: "C" });
    expect([next.date, next.shift]).toEqual(["2026-12-11", "A"]);
  });

  it("reads rows pasted from a Bulgarian Excel sheet", () => {
    const { shifts, errors } = parsePastedShifts(
      "Дата\tСмяна\tПланирано\tСкорост\tПроизведени\tГодни\tПрестой\n" +
        "10.12.2026\tB\t480\t420\t182 088\t\t45\n" +
        "11.12.2026\tА\t480\t420,5\t180000\t179000\t\n" +
        "вчера\t\t480\n",
    );
    expect(shifts).toHaveLength(2);
    expect(shifts[0]).toMatchObject({ date: "2026-12-10", shift: "B", total: 182088, good: null, unplannedStopMinutes: 45 });
    expect(shifts[1]).toMatchObject({ shift: "A", speed: 420.5, good: 179000 });
    expect(errors).toEqual([expect.stringMatching(/Ред 4/)]);
  });
});

describe("periods", () => {
  it("adds the comparison period only when it has data", () => {
    const p = newPeriods();
    p.before.shifts = [rubin];
    expect(Object.keys(periodFiles(p).files)).toEqual(["beforeOee"]);
    p.after.shifts = [{ ...rubin, date: "2026-12-20" }];
    expect(Object.keys(periodFiles(p).files).sort()).toEqual(["afterOee", "beforeOee"]);
  });

  it("names the period in an error", () => {
    const p = newPeriods();
    p.before.shifts = [rubin];
    p.after.shifts = [{ ...rubin, speed: null }];
    expect(() => periodFiles(p)).toThrow(/Период за сравнение/);
  });
});

describe("names and identical shifts", () => {
  it("keeps the shift name and lists saved shifts newest first", () => {
    const a = { ...rubin, shift: "A" as const, name: "Нощна, екип 2" };
    const b = { ...rubin, shift: "B" as const, name: "" };
    const text = shiftsCsv([a, b]);
    expect(parseOee(text).report.issues).toEqual([]);
    expect(savedShifts(text).map((s) => s.name)).toEqual(["Смяна B", "Нощна, екип 2"]);
  });

  it("saves an identical shift typed twice only once", () => {
    const a = { ...rubin, shift: "A" as const };
    expect(parseOee(shiftsCsv([a, { ...a, id: "other" }])).data).toHaveLength(1);
  });
});
