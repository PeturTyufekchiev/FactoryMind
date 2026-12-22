import { describe, expect, it } from "vitest";
import { beltActivity } from "./belt-activity";
import type { MachineState, SimState } from "./simulation";

const machine = (state: MachineState, processed: number) => ({
  state,
  processed,
  credit: 0,
  repairRemaining: 0,
  maintenanceRemaining: 0,
  downSeconds: 0,
  failures: 0,
});

const sim = (
  seconds: number,
  machines: [MachineState, number][],
  inFlight?: number[],
): SimState => ({
  seconds,
  introduced: 0,
  good: 0,
  scrap: 0,
  buffers: machines.slice(0, -1).map(() => 0),
  machines: machines.map(([s, p]) => machine(s, p)),
  rng: 1,
  qualityRng: 1,
  affectedSeconds: 0,
  history: [],
  ...(inFlight ? { transit: inFlight.map((n) => ({ inFlight: n, arrivals: {} })) } : {}),
});

const rates = [60, 60, 60];

describe("belt activity", () => {
  it("shows the line ready before the first second", () => {
    expect(beltActivity(null, sim(0, [["idle", 0], ["idle", 0], ["idle", 0]]), rates).active)
      .toEqual([true, true]);
  });

  it("counts a short wait between units as work, but not a breakdown", () => {
    const first = beltActivity(null, sim(10, [["running", 10], ["running", 9], ["running", 8]]), rates);
    const next = beltActivity(first.memory, sim(11, [["running", 11], ["starved", 9], ["breakdown", 9]]), rates);
    expect(next.working).toEqual([true, true, false]);
    const later = beltActivity(next.memory, sim(14, [["running", 14], ["starved", 9], ["breakdown", 9]]), rates);
    expect(later.working).toEqual([true, false, false]);
  });

  it("stops the belt after a broken machine at once", () => {
    const first = beltActivity(null, sim(10, [["running", 10], ["running", 9], ["running", 8]]), rates);
    const next = beltActivity(first.memory, sim(11, [["breakdown", 10], ["running", 10], ["running", 9]]), rates);
    expect(next.active).toEqual([false, true]);
  });

  it("keeps a downstream belt moving until that machine runs out, then stops it", () => {
    let step = beltActivity(null, sim(10, [["running", 10], ["running", 9], ["running", 8]]), rates);
    // Machine 2 still works off its input after machine 1 broke.
    step = beltActivity(step.memory, sim(11, [["breakdown", 10], ["running", 10], ["running", 9]]), rates);
    expect(step.active[1]).toBe(true);
    // Its input is empty from second 12 on: starved, nothing more passed on.
    step = beltActivity(step.memory, sim(12, [["breakdown", 10], ["starved", 10], ["running", 10]]), rates);
    expect(step.active[1]).toBe(true);
    step = beltActivity(step.memory, sim(14, [["breakdown", 10], ["starved", 10], ["starved", 10]]), rates);
    expect(step.active).toEqual([false, false]);
  });

  it("lets product still on a conveyor finish its trip", () => {
    const first = beltActivity(null, sim(10, [["running", 10], ["running", 9]], [3]), [60, 60]);
    const next = beltActivity(first.memory, sim(20, [["breakdown", 10], ["running", 12]], [2]), [60, 60]);
    expect(next.active).toEqual([true]);
  });

  it("starts over when the simulation is reset", () => {
    const late = beltActivity(null, sim(500, [["starved", 50], ["starved", 50]]), [60, 60]);
    expect(beltActivity(late.memory, sim(0, [["idle", 0], ["idle", 0]]), [60, 60]).active).toEqual([true]);
  });
});
