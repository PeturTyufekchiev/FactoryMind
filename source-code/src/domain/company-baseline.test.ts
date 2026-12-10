import { describe, expect, it } from "vitest";
import {
  baselineDifferences,
  baselineFromScenario,
  baselineReminderDue,
  changesBaseline,
  freshReminder,
  reminderAfterRun,
  reminderPutOff,
} from "./company-baseline";
import { defaultConfig, type SimConfig } from "./simulation";

const base = (): SimConfig => structuredClone(defaultConfig);

describe("company baseline", () => {
  it("takes the scenario's numbers but keeps the line as it is", () => {
    const current = base();
    current.machines[0].position = { col: 0, row: 0 };
    const scenario = base();
    scenario.durationMinutes = 120;
    scenario.scrapRate = 0.05;
    scenario.machines[0].rate = current.machines[0].rate + 3;
    scenario.machines[0].position = { col: 9, row: 9 };
    scenario.machines[1].name = "Друго име";
    const next = baselineFromScenario(current, scenario);
    expect(next.durationMinutes).toBe(120);
    expect(next.scrapRate).toBe(0.05);
    expect(next.machines[0].rate).toBe(current.machines[0].rate + 3);
    expect(next.machines[0].position).toEqual({ col: 0, row: 0 });
    expect(next.machines[1].name).toBe(current.machines[1].name);
  });

  it("never keeps a planned demo breakdown", () => {
    const scenario = base();
    scenario.scenarioBreakdown = {
      machineId: scenario.machines[1].id,
      atSecond: 60,
      repairMinutes: 3,
    };
    expect(baselineFromScenario(base(), scenario).scenarioBreakdown).toBeUndefined();
    expect(changesBaseline(base(), scenario)).toBe(false);
  });

  it("refuses values the simulation cannot run", () => {
    const scenario = base();
    scenario.durationMinutes = -5;
    expect(() => baselineFromScenario(base(), scenario)).toThrow();
    expect(changesBaseline(base(), scenario)).toBe(false);
  });

  it("reminds for six runs, rests, then comes back until set", () => {
    const day = 24 * 60 * 60 * 1000;
    let m = freshReminder;
    expect(baselineReminderDue(m, false, 0)).toBe(false);
    for (let run = 1; run <= 6; run++) {
      m = reminderAfterRun(m, 0);
      expect(baselineReminderDue(m, false, 0)).toBe(true);
    }
    m = reminderAfterRun(m, 0);
    expect(baselineReminderDue(m, false, 2 * day)).toBe(false);
    expect(baselineReminderDue(m, false, 3 * day)).toBe(true);
    expect(baselineReminderDue(m, true, 3 * day)).toBe(false);
    m = reminderPutOff(m, 3 * day);
    expect(baselineReminderDue(m, false, 9 * day)).toBe(false);
    expect(baselineReminderDue(m, false, 10 * day)).toBe(true);
    for (let i = 0; i < 5; i++) m = reminderPutOff(m, 0);
    expect(m.hiddenUntil).toBe(28 * day);
  });

  it("lists the changed numbers in words", () => {
    const after = base();
    after.scrapRate = 0.05;
    after.machines[0].rate += 1;
    const diff = baselineDifferences(base(), after);
    expect(diff).toHaveLength(2);
    expect(diff[0]).toEqual({ label: "Брак · %", from: base().scrapRate * 100, to: 5 });
    expect(diff[1].label).toContain(after.machines[0].name);
  });
});
