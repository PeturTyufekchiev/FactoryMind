import { describe, it, expect } from "vitest";
import { optimizeScenarios, type OptimizationOptions } from "./optimization";
import { defaultConfig, MAX_RATE, searchScenarios } from "./simulation";
import { localMinute, replayEvents, activeEvents } from "./replay";
import { escapeHtml, factoryReport } from "./report";
import { clayFactory } from "./factories";
import type { Downtime } from "./data";
const config = {
  ...structuredClone(defaultConfig),
  durationMinutes: 2,
  machines: defaultConfig.machines
    .slice(0, 2)
    .map((m, i) => ({ ...m, buffer: i ? 0 : 10 })),
};
const options: OptimizationOptions = {
  objective: "output",
  rateIncrease: 0.2,
  repairReduction: 0.25,
  repetitions: 3,
  budget: 100,
  capacityCost: 10,
  repairCost: 5,
  minimumGood: 0,
};
describe("paired multi-seed scenario search", () => {
  it("is reproducible, includes paired changes, preserves the source and shares seeds", () => {
    const original = structuredClone(config),
      a = optimizeScenarios(config, options),
      b = optimizeScenarios(config, options);
    expect(a).toEqual(b);
    expect(config).toEqual(original);
    expect(a.evaluated).toBe(11);
    expect(a.ranked.some((c) => c.changes.length === 2)).toBe(true);
    for (const c of a.ranked) {
      expect(c.seeds).toEqual(a.baseline.seeds);
      expect(c.minimumGood).toBeLessThanOrEqual(c.good);
      expect(c.maximumGood).toBeGreaterThanOrEqual(c.good);
    }
  });
  it("respects budget and worst tested output and rejects unbounded work", () => {
    const result = optimizeScenarios(config, { ...options, budget: 0 });
    expect(result.evaluated).toBe(1);
    expect(result.excludedByBudget).toBe(10);
    expect(
      optimizeScenarios(config, { ...options, minimumGood: 1e9 }).ranked,
    ).toHaveLength(0);
    expect(() =>
      optimizeScenarios(config, { ...options, repetitions: 1 }),
    ).toThrow();
    expect(() =>
      optimizeScenarios(
        { ...structuredClone(defaultConfig), durationMinutes: 1440 },
        { ...options, repetitions: 10 },
      ),
    ).toThrow();
  });
});
it("searches a line that already runs near the fastest speed allowed", () => {
  const fast = structuredClone(config);
  fast.machines[0].rate = 9000;
  const speeds = (configs: (typeof config)[]) => configs.map((c) => c.machines[0].rate);
  const paired = optimizeScenarios(fast, options);
  expect(Math.max(...speeds(paired.ranked.map((c) => c.config)))).toBe(MAX_RATE);
  const single = searchScenarios(fast, { objective: "output", maxRateIncrease: 0.2, maxRepairReduction: 0.25, minGood: 0 });
  expect(Math.max(...speeds(single.ranked.map((c) => c.config)))).toBe(MAX_RATE);
});
describe("historical replay", () => {
  const row = {
    start: "2026-11-25T10:00",
    end: "2026-11-25T10:10",
    sourceRow: 2,
  } as Downtime;
  it("uses factory-local coordinates and half-open intervals", () => {
    expect(localMinute("bad")).toBeNull();
    const events = replayEvents([
      row,
      { ...row, start: row.end, end: row.start },
    ]);
    expect(events).toHaveLength(1);
    expect(activeEvents(events, localMinute(row.start)!)).toHaveLength(1);
    expect(activeEvents(events, localMinute(row.end)!)).toHaveLength(0);
  });
});
describe("shareable report", () => {
  it("escapes untrusted fields and handles empty denominators", () => {
    expect(escapeHtml("<script>")).toBe("&lt;script&gt;");
    const html = factoryReport(
      { ...clayFactory, name: "<img src=x onerror=alert(1)>" },
      [],
      [],
      { period: "before", from: "", to: "" },
      true,
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("No prediction accuracy");
    expect(html).not.toContain("NaN");
  });
});

describe("English UI translation boundaries", () => {
  it("translates static UI and dynamic descriptors while preserving user identifiers", async () => {
    const { translate } = await import("../i18n/translate");
    expect(translate("Фабричен симулатор")).toBe("Factory simulator");
    expect(translate("Паспорт · Частна фирма ABC")).toBe(
      "Passport · Частна фирма ABC",
    );
    expect(translate("6 мин.")).toBe("6 min");
    expect(translate("TEST-MODEL-123")).toBe("TEST-MODEL-123");
  });
});

describe("activating an archived normalized import", () => {
  it("reconstructs a valid CSV with explicit synthetic origin and row lineage", async () => {
    const { archiveCsv } = await import("./dataset-archive");
    const { parseOee } = await import("./data");
    const csv = archiveCsv(
      "oee",
      [
        {
          source_row: 7,
          shift_date: "2026-09-01",
          oee: 0.72,
          availability: 0.8,
          performance: 1.1,
          quality: 0.9,
          good_seconds: 100,
          slow_seconds: 20,
          planned_seconds: 150,
          ideal_quantity: 100,
          planned_stop_seconds: 10,
          unplanned_stop_seconds: 20,
          good_quantity: 99,
          total_quantity: 110,
        },
      ],
      { datasetId: "dataset-1", factoryId: "lumos-led", synthetic: true },
    );
    const parsed = parseOee(csv);
    expect(parsed.report.rejected).toBe(0);
    expect(parsed.data[0]).toMatchObject({
      goodQuantity: 99,
      totalQuantity: 110,
      performance: 1.1,
      provenance: "synthetic",
      date: "2026-09-01",
    });
    expect(csv).toContain("ArchiveSourceRow");
    expect(csv).toContain("dataset-1");
  });
  it("does not silently discard seconds when reconstructing source times", async () => {
    const { archiveCsv } = await import("./dataset-archive");
    expect(() =>
      archiveCsv(
        "downtime",
        [
          {
            shift_date: "2026-09-01",
            started_at: "2026-09-01T12:00:59",
            ended_at: "2026-09-01T12:30:00",
          },
        ],
        { datasetId: "d", factoryId: "f", synthetic: false },
      ),
    ).toThrow("точност");
  });
});
