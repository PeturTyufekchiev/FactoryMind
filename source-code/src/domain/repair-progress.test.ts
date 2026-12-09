import { describe, expect, it } from "vitest";
import {
  downProgress,
  downRemaining,
  formatCountdown,
  trackDownTotals,
} from "./repair-progress";
import type { MachineRuntime } from "./simulation";

const machine = (state: MachineRuntime["state"], repair = 0, maintenance = 0) =>
  ({
    state,
    credit: 0,
    repairRemaining: repair,
    maintenanceRemaining: maintenance,
    processed: 0,
    downSeconds: 0,
    failures: 0,
  }) satisfies MachineRuntime;

describe("repair progress", () => {
  it("reads the time left only for stopped machines", () => {
    expect(downRemaining(machine("breakdown", 120))).toBe(120);
    expect(downRemaining(machine("maintenance", 0, 30))).toBe(30);
    expect(downRemaining(machine("running", 99))).toBeNull();
  });

  it("remembers the length of a stop and forgets it once the machine runs", () => {
    let totals = trackDownTotals([], [machine("breakdown", 179)]);
    expect(totals).toEqual([180]);
    totals = trackDownTotals(totals, [machine("breakdown", 90)]);
    expect(totals).toEqual([180]);
    expect(downProgress(90, totals[0])).toBeCloseTo(0.5);
    expect(trackDownTotals(totals, [machine("running")])).toEqual([0]);
  });

  it("formats minutes and seconds", () => {
    expect(formatCountdown(155)).toBe("02:35");
    expect(formatCountdown(-3)).toBe("00:00");
  });
});
