import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  parseOee,
  parseDowntime,
  normalizeDate,
  normalizeNumber,
  filterDates,
} from "./data";
import { losses, metrics, diagnostics, pareto, safeRatio } from "./analytics";
import {
  defaultConfig,
  createSimulation,
  advanceSimulation,
  runSimulation,
  injectBreakdown,
  injectMaintenance,
  conservation,
  searchScenarios,
  validateConfig,
} from "./simulation";
import { finance } from "./finance";
import { can } from "../lib/auth";
const original = (name: string) =>
  readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf8");
const before = parseOee(original("OEEdataset.csv")),
  after = parseOee(original("OEEdataset_afterLSS.csv"));
const downBefore = parseDowntime(original("DowntimeDataset.csv")),
  downAfter = parseDowntime(original("DowntimeDataset_afterLSS.csv"));
const simpleConfig = () => ({
  ...structuredClone(defaultConfig),
  durationMinutes: 2,
  scrapRate: 0,
  machines: [
    {
      id: "first",
      name: "First",
      rate: 60,
      buffer: 5,
      mtbfMinutes: 0,
      repairMinutes: 1,
    },
    {
      id: "last",
      name: "Last",
      rate: 60,
      buffer: 0,
      mtbfMinutes: 0,
      repairMinutes: 1,
    },
  ],
});

describe("Original CSV schemas and provenance controls", () => {
  it("loads all four verified record counts with no rejected source records", () => {
    expect([
      before.data.length,
      after.data.length,
      downBefore.data.length,
      downAfter.data.length,
    ]).toEqual([62, 43, 635, 540]);
    for (const parsed of [before, after, downBefore, downAfter])
      expect(parsed.report.rejected).toBe(0);
  });
  it("ignores empty rows and 1002 empty columns without inventing values", () => {
    expect(downAfter.report.emptyColumns).toBe(1002);
    expect(downAfter.report.blankRows).toBe(2482);
    expect(before.report.blankRows).toBe(3);
  });
  it("preserves and flags all 11 performance values above 100%", () => {
    expect(before.data.filter((r) => r.performance > 1)).toHaveLength(2);
    expect(after.data.filter((r) => r.performance > 1)).toHaveLength(9);
    expect(after.data.some((r) => r.performance > 1.07)).toBe(true);
  });
  it("detects the 11 OEE discrepancies above rounding tolerance", () => {
    expect(before.report.issues.filter((i) => i.field === "oee")).toHaveLength(
      11,
    );
    expect(after.report.issues.filter((i) => i.field === "oee")).toHaveLength(
      0,
    );
  });
  it("retains source record numbers and missing optional notes", () => {
    expect(before.data[0].sourceRow).toBe(2);
    expect(downBefore.data).toHaveLength(635);
    expect(
      downBefore.report.issues.filter((i) => i.field === "note"),
    ).toHaveLength(25);
  });
  it("handles quoted fields, BOM, duplicate rows, and a missing numeric value", () => {
    const lines = original("OEEdataset.csv").trim().split(/\r?\n/);
    const header = lines[0];
    const first = lines[1];
    const repeated = parseOee(`${header}\n${first}\n${first}`);
    expect(repeated.report.duplicates).toBe(1);
    expect(repeated.data).toHaveLength(2);
    const bad = first.split(",");
    bad[2] = "";
    const missing = parseOee(`${header}\n${bad.join(",")}`);
    expect(missing.report.rejected).toBe(1);
    expect(missing.data).toHaveLength(0);
    const withQuoted = first.split(",");
    withQuoted[1] = '"82,54%"';
    expect(
      parseOee(`${header}\n${withQuoted.join(",")}`).data[0].oee,
    ).toBeCloseTo(0.8254);
  });
  it("rejects ambiguous schema, malformed CSV, nonempty unnamed columns, invalid calendar dates", () => {
    expect(() => parseOee("Date,OEE\n1/1/26,.5")).toThrow(/колона/);
    expect(() => parseOee('"unterminated')).toThrow();
    const source = original("OEEdataset.csv").split(/\r?\n/);
    expect(() => parseOee(`${source[0]},\n${source[1]},data`)).toThrow(
      /няма име/,
    );
    expect(() => normalizeDate("2/30/26")).toThrow();
    expect(normalizeDate("12/18/25")).toBe("2025-12-18");
  });
  it("normalizes percentages, decimal commas and rejects missing or nonfinite input", () => {
    expect(normalizeNumber("95.5%")).toBe(0.955);
    expect(normalizeNumber("1,25")).toBe(1.25);
    for (const value of ["", "Infinity", "NaN", "1,2,3", "1e999"])
      expect(() => normalizeNumber(value)).toThrow();
  });
});
describe("Historical KPI calculations", () => {
  it("matches independent source totals and arithmetic OEE means", () => {
    const b = metrics(before.data),
      a = metrics(after.data);
    expect(b.good).toBe(1926383);
    expect(a.good).toBe(1299662);
    expect(b.total).toBe(1955731);
    expect(a.total).toBe(1342331);
    expect(b.meanOee).toBeCloseTo(0.5906967741935484, 12);
    expect(a.meanOee).toBeCloseTo(0.6430287800465116, 12);
    expect(b.quality).toBeCloseTo(1926383 / 1955731, 12);
    expect(b.goodPerHour).toBeCloseTo(1926383 / (1983454 / 3600), 9);
  });
  it("keeps arithmetic OEE separate from time-weighted OEE", () => {
    const rows = [
      { ...before.data[0], oee: 0.5, plannedSeconds: 100 },
      { ...before.data[0], oee: 1, plannedSeconds: 300 },
    ];
    const m = metrics(rows);
    expect(m.meanOee).toBe(0.75);
    expect(m.weightedOee).toBe(0.875);
  });
  it("uses null for undefined ratios and handles empty filters", () => {
    expect(safeRatio(1, 0)).toBeNull();
    expect(metrics([]).meanOee).toBeNull();
    expect(metrics([]).quality).toBeNull();
    expect(filterDates(before.data, "2027-01-01", "2027-01-02")).toHaveLength(
      0,
    );
  });
  it("keeps all three stop classifications and sums supplied durations", () => {
    const d = diagnostics(downAfter.data);
    expect(d.events).toBe(540);
    expect(d.failures).toBe(116);
    expect(d.minutes).toBeCloseTo(d.unplanned + d.included + d.excluded, 6);
    expect(downBefore.data.filter((r) => r.type === "Unplanned")).toHaveLength(
      438,
    );
    const ranked = pareto(downAfter.data, "location");
    expect(ranked.at(-1)?.cumulative).toBeCloseTo(100, 8);
    expect(d.meanMinutes).toBeCloseTo(d.minutes / 540, 10);
  });
});
describe("Deterministic material-flow engine", () => {
  it("reproduces identical results with identical inputs", () => {
    expect(runSimulation(defaultConfig)).toEqual(runSimulation(defaultConfig));
  });
  it("does not depend on animation chunk size", () => {
    const config = simpleConfig();
    let state = createSimulation(config);
    for (let i = 0; i < 120; i++) state = advanceSimulation(config, state, 1);
    expect(state).toEqual(runSimulation(config));
  });
  it("keeps failure draws independent from throughput and quality draws", () => {
    const base = { ...structuredClone(defaultConfig), durationMinutes: 15 };
    base.machines.forEach((m) => {
      m.mtbfMinutes = 3;
    });
    const alternative = structuredClone(base);
    alternative.machines[1].rate *= 2;
    alternative.scrapRate = 0.8;
    const first = runSimulation(base),
      second = runSimulation(alternative);
    expect(first.machines.map((m) => [m.failures, m.downSeconds])).toEqual(
      second.machines.map((m) => [m.failures, m.downSeconds]),
    );
  });
  it("has a known two-station result and one-second transfer delay", () => {
    const config = simpleConfig();
    const result = runSimulation(config);
    expect(result.good).toBe(119);
    expect(result.introduced).toBe(120);
    expect(result.buffers).toEqual([1]);
    expect(conservation(result)).toBe(true);
  });
  it("conserves products and respects finite buffers over 10 random seeds", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const config = {
        ...structuredClone(defaultConfig),
        durationMinutes: 15,
        seed,
        scrapRate: seed / 20,
      };
      let state = createSimulation(config);
      for (let i = 0; i < 15; i++) {
        state = advanceSimulation(config, state, 60);
        expect(conservation(state)).toBe(true);
        expect(state.good).toBeGreaterThanOrEqual(0);
        state.buffers.forEach((value, index) => {
          expect(Number.isInteger(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(config.machines[index].buffer);
        });
      }
    }
  });
  it("handles zero capacity, blockage and starvation", () => {
    const blocked = simpleConfig();
    blocked.machines[1].rate = 0;
    const result = runSimulation(blocked);
    expect(result.good).toBe(0);
    expect(result.buffers[0]).toBe(5);
    expect(result.machines[0].state).toBe("blocked");
    expect(conservation(result)).toBe(true);
    const starved = simpleConfig();
    starved.machines[0].rate = 0;
    expect(runSimulation(starved).machines[1].state).toBe("starved");
  });
  it("stops a machine during injected repair, resumes and preserves its input state", () => {
    const config = simpleConfig();
    const initial = createSimulation(config);
    const broken = injectBreakdown(initial, 0, 0.5);
    expect(initial.machines[0].repairRemaining).toBe(0);
    const state = advanceSimulation(config, broken, 30);
    expect(state.introduced).toBe(0);
    expect(state.machines[0].downSeconds).toBe(30);
    expect(advanceSimulation(config, state, 1).introduced).toBe(1);
    expect(conservation(state)).toBe(true);
  });
  it("supports maintenance, all scrap and simulation end boundaries", () => {
    const config = simpleConfig();
    config.scrapRate = 1;
    const state = runSimulation(config);
    expect(state.good).toBe(0);
    expect(state.scrap).toBe(119);
    expect(conservation(state)).toBe(true);
    const maintenance = advanceSimulation(
      config,
      injectMaintenance(createSimulation(config), 0, 0.5),
      10,
    );
    expect(maintenance.machines[0].state).toBe("maintenance");
    expect(advanceSimulation(config, state, 20)).toEqual(state);
  });
  it("rejects invalid configurations, time steps and repair durations", () => {
    for (const change of [
      { durationMinutes: 0 },
      { durationMinutes: 1500 },
      { scrapRate: -1 },
      { seed: NaN },
      { scrapRate: 1.1 },
    ])
      expect(() =>
        validateConfig({ ...structuredClone(defaultConfig), ...change }),
      ).toThrow();
    const config = simpleConfig();
    config.machines[0].buffer = 0;
    expect(() => runSimulation(config)).toThrow();
    expect(() =>
      injectBreakdown(createSimulation(defaultConfig), 0, -1),
    ).toThrow();
    expect(() =>
      advanceSimulation(defaultConfig, createSimulation(defaultConfig), 0.1),
    ).toThrow();
  });
  it("ranks only feasible evaluated alternatives and reports an empty feasible set", () => {
    const config = { ...structuredClone(defaultConfig), durationMinutes: 5 };
    const options = {
      objective: "output" as const,
      maxRateIncrease: 0.2,
      maxRepairReduction: 0.25,
      minGood: 0,
    };
    const result = searchScenarios(config, options);
    expect(result.evaluated).toBe(13);
    expect(
      result.ranked.every(
        (r, i) => !i || r.result.good <= result.ranked[i - 1].result.good,
      ),
    ).toBe(true);
    expect(
      searchScenarios(config, { ...options, minGood: 1e9 }).ranked,
    ).toHaveLength(0);
  });
});
describe("Financial assumptions and access", () => {
  const input = {
    marginPerUnit: 2,
    fixedCostPerHour: 10,
    variableCostPerUnit: 1,
    investment: 1000,
    hoursPerMonth: 100,
    months: 2,
  };
  const base = { good: 100, total: 110, minutes: 60, affectedMinutes: 10 },
    alt = { good: 120, total: 130, minutes: 60, affectedMinutes: 5 };
  it("uses contribution margin once and correct ROI/payback units", () => {
    const result = finance(input, base, alt);
    expect(result.monthlySavings).toBe(4000);
    expect(result.netBenefit).toBe(7000);
    expect(result.roi).toBe(7);
    expect(result.paybackMonths).toBe(0.25);
    expect(result.costPerGood).toBeCloseTo(140 / 120);
  });
  it("avoids division by zero and reports no payback for negative savings", () => {
    expect(finance({ ...input, investment: 0 }, base, alt).roi).toBeNull();
    expect(finance(input, alt, base).paybackMonths).toBeNull();
    expect(finance(input, base, { ...alt, good: 0 }).costPerGood).toBeNull();
  });
  it("rejects invalid and incomplete financial inputs", () => {
    expect(() => finance({ ...input, marginPerUnit: -1 }, base, alt)).toThrow();
    expect(() => finance({ ...input, months: 0 }, base, alt)).toThrow();
    expect(() =>
      finance({ ...input, hoursPerMonth: NaN }, base, alt),
    ).toThrow();
    expect(() => finance(input, { ...base, minutes: 0 }, alt)).toThrow();
  });
  it("restricts frontend actions, independently of pending live RLS checks", () => {
    expect(can(null, "read")).toBe(false);
    expect(can("operator", "save")).toBe(true);
    for (const action of ["finance", "import", "users", "configure"] as const)
      expect(can("operator", action)).toBe(false);
    expect(can("administrator", "users")).toBe(true);
  });
});
it("names the biggest loss of the planned time, and never a negative one", () => {
  const shift = {
    plannedSeconds: 1000, goodSeconds: 900, slowSeconds: 0, idealQuantity: 100,
    totalQuantity: 50, goodQuantity: 45, oee: 0.405,
    plannedStopSeconds: 0, unplannedStopSeconds: 100,
  } as Parameters<typeof losses>[0][number];
  expect(losses([shift]).map((l) => [l.kind, +l.share.toFixed(3)])).toEqual([
    ["speed", 0.45],
    ["stops", 0.1],
    ["scrap", 0.045],
  ]);
  // Nothing ran: all of it is a stop. Above 100% is no loss. No shifts, no answer.
  expect(losses([{ ...shift, goodSeconds: 0, idealQuantity: 0, totalQuantity: 0, goodQuantity: 0 }])[0]).toEqual({ kind: "stops", share: 1 });
  expect(losses([{ ...shift, goodSeconds: 1100, totalQuantity: 130, goodQuantity: 130 }]).every((l) => l.share === 0)).toBe(true);
  expect(losses([])).toEqual([]);
});
