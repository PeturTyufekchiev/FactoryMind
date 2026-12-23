import { describe, it, expect } from "vitest";
import {
  assessCondition,
  serviceDueDate,
  actualCost,
  compareReplacement,
  stockState,
  similarKnowledge,
  jobConflict,
  daysUntil,
  calendarDays,
  stepCalendar,
  popUps,
  type Asset,
  type ReplacementInput,
  type WorkOrder,
  type Part,
  type Knowledge,
  type Incident,
  type MaintenanceNotice,
} from "./maintenance";
const asset: Asset = {
  id: "a",
  workspace_id: "w",
  machine_id: "m",
  name: "Machine",
  manufacturer: "Maker",
  model: "M1",
  active: true,
  revision: 1,
  created_at: "2026-01-01",
  data: {},
};
const input: ReplacementInput = {
  years: 3,
  repairInitial: 100,
  newPrice: 1000,
  installation: 100,
  sale: 200,
  annualRepair: 300,
  newAnnualRepair: 50,
  annualEnergy: 1000,
  newAnnualEnergy: 500,
  energyPrice: 0.2,
  annualOutput: 1000,
  newAnnualOutput: 1100,
  margin: 1,
  discount: 0,
  remainingLife: 10,
  newLife: 10,
};
describe("maintenance rules and data honesty", () => {
  it("does not label absent or stale sensor data healthy", () => {
    expect(assessCondition(asset, []).risk).toBe(-1);
    expect(
      assessCondition(
        { ...asset, data: { temperatureLimit: 80 } },
        [
          {
            id: "o",
            asset_id: "a",
            measured_at: "2020-01-01",
            metric: "temperature",
            value: 10,
            unit: "°C",
            source: "meter",
          },
        ],
        new Date("2026-11-25"),
      ).risk,
    ).toBe(-1);
  });
  it("escalates configured threshold and excludes incompatible units", () => {
    const obs = {
      id: "o",
      asset_id: "a",
      measured_at: "2026-11-25T08:00:00Z",
      metric: "temperature",
      value: 90,
      unit: "°C",
      source: "meter",
    };
    expect(
      assessCondition(
        { ...asset, data: { temperatureLimit: 80 } },
        [obs],
        new Date("2026-11-25T09:00:00Z"),
      ).risk,
    ).toBe(3);
    expect(
      assessCondition(
        { ...asset, data: { temperatureLimit: 80 } },
        [{ ...obs, unit: "F" }],
        new Date("2026-11-25T09:00:00Z"),
      ).risk,
    ).toBe(-1);
  });
  it("treats overdue service as a technical check and warranty dates by calendar day", () => {
    expect(
      assessCondition(
        { ...asset, data: { nextService: "2026-11-24" } },
        [],
        new Date("2026-11-25"),
      ).risk,
    ).toBe(3);
    expect(daysUntil("2026-11-25", new Date("2026-11-25T18:00:00Z"))).toBe(0);
  });
  it("derives calendar service from last service and manufacturer interval", () => {
    const a = {
      ...asset,
      data: { lastServiceDate: "2026-10-01", serviceDays: 30 },
    };
    expect(serviceDueDate(a)).toBe("2026-10-31");
    expect(assessCondition(a, [], new Date("2026-11-25")).risk).toBe(3);
  });
  it("keeps incomplete repair costs unknown", () => {
    const cost = {
      job_id: "j",
      currency: "EUR",
      parts: 10,
      labor: 20,
      external: null,
      transport: 0,
      extra: 0,
      estimated_loss: 100,
      parts_snapshot: [],
    };
    expect(actualCost(cost)).toBe(null);
    expect(actualCost({ ...cost, external: 0 })).toBe(30);
  });
  it("uses reservations when computing available stock", () => {
    const p = { id: "p", quantity: 5, minimum: 2 } as Part;
    expect(
      stockState(p, [{ job_id: "j", part_id: "p", quantity: 3 }]),
    ).toMatchObject({
      available: 2,
      reserved: 3,
      status: "Критична",
      order: 2,
    });
  });
  it("matches knowledge only for the same explicit machine model", () => {
    const incident = {
      code: "E1",
      symptoms: "bearing",
      description: "noise",
    } as Incident;
    const k = {
      id: "k",
      manufacturer: "Maker",
      model: "M1",
      code: "E1",
      symptoms: "bearing",
      cause: "known",
      confirmed: true,
    } as Knowledge;
    expect(similarKnowledge(asset, incident, [k])).toHaveLength(1);
    expect(
      similarKnowledge({ ...asset, model: "M2" }, incident, [k]),
    ).toHaveLength(0);
    expect(
      similarKnowledge({ ...asset, model: "" }, incident, [
        { ...k, model: "" },
      ]),
    ).toHaveLength(0);
  });
  it("finds overlap for the same machine or assigned technician", () => {
    const job = {
      id: "a",
      asset_id: "asset",
      assignee_id: "tech",
      start_at: "2026-11-25T10:00Z",
      due_at: "2026-11-25T12:00Z",
    };
    expect(
      jobConflict(job, [{ ...job, id: "b", status: "planned" } as WorkOrder]),
    ).toHaveLength(1);
    expect(
      jobConflict(job, [{ ...job, id: "b", status: "cancelled" } as WorkOrder]),
    ).toHaveLength(0);
  });
});
describe("repair versus replacement", () => {
  it("calculates transparent TCO, NPV and payback without counting historical costs", () => {
    const r = compareReplacement(input);
    expect(r.repairTco).toBe(1600);
    expect(r.replaceTco).toBe(1350);
    expect(r.annualSaving).toBe(450);
    expect(r.net).toBe(550);
    expect(r.npv).toBe(550);
    expect(r.payback).toBeCloseTo(800 / 450);
  });
  it("discounts future benefits and handles zero or negative savings", () => {
    expect(compareReplacement({ ...input, discount: 0.1 }).npv).toBeLessThan(
      compareReplacement(input).npv,
    );
    expect(
      compareReplacement({
        ...input,
        annualRepair: 0,
        annualEnergy: 0,
        newAnnualOutput: 500,
      }).payback,
    ).toBeNull();
  });
  it("rejects invalid values and unmodeled lifetime horizons", () => {
    expect(() => compareReplacement({ ...input, newPrice: -1 })).toThrow();
    expect(() => compareReplacement({ ...input, energyPrice: NaN })).toThrow();
    expect(() =>
      compareReplacement({ ...input, years: 10, remainingLife: 5 }),
    ).toThrow("живот");
  });
});

describe("calendar days", () => {
  it("starts the week on Monday, across a new year", () => {
    expect(calendarDays("2027-01-03", "week")).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
    expect(calendarDays("2026-12-28", "week")[0]).toBe("2026-12-28");
    expect(calendarDays("2028-02-10", "month")).toHaveLength(29);
    expect(calendarDays("2026-12-23", "day")).toEqual(["2026-12-23"]);
  });
  it("steps by a day, a week and a month without skipping a short one", () => {
    expect(stepCalendar("2026-12-31", "day", 1)).toBe("2027-01-01");
    expect(stepCalendar("2027-01-03", "week", -1)).toBe("2026-12-27");
    expect(stepCalendar("2027-01-31", "month", 1)).toBe("2027-02-28");
    expect(stepCalendar("2027-01-15", "month", -1)).toBe("2026-12-15");
    expect(stepCalendar("2027-03-31", "month", -1)).toBe("2027-02-28");
    expect(stepCalendar("2026-12-31", "month", 1)).toBe("2027-01-31");
  });
});
describe("what pops up", () => {
  const notice = (id: string, category: string) =>
    ({ id, category, created_at: `2026-12-23T10:00:0${id}Z` }) as MaintenanceNotice;
  const ids = (list: MaintenanceNotice[]) => list.map((n) => n.id).join("");
  it("opens with breakdowns only and then shows everything new, breakdowns first", () => {
    const start = popUps([], [notice("1", "service"), notice("2", "incident")], true);
    expect(ids(start)).toBe("2");
    expect(ids(popUps(start, [notice("3", "stock"), notice("4", "incident")], false))).toBe("423");
  });
  it("keeps every breakdown, and only three of the rest", () => {
    const many = ["1", "2", "3", "4", "5"].map((id) => notice(id, "task"));
    expect(ids(popUps([notice("0", "incident")], many, false))).toBe("0543");
  });
});
