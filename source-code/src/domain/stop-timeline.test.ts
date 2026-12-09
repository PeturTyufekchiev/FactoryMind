import { describe, expect, it } from "vitest";
import { stopBars, trackStops } from "./stop-timeline";
import type { MachineRuntime, SimState } from "./simulation";

const runtime = ([state, downSeconds]: [MachineRuntime["state"], number]): MachineRuntime => ({
  state,
  credit: 0,
  repairRemaining: 0,
  maintenanceRemaining: 0,
  processed: 0,
  downSeconds,
  failures: 0,
});

const at = (seconds: number, ...machines: [MachineRuntime["state"], number][]) =>
  ({ seconds, machines: machines.map(runtime) }) as SimState;

describe("stop timeline", () => {
  it("places a stop exactly from the machine's own count of stopped seconds", () => {
    const a = at(30, ["running", 0], ["running", 0]);
    const b = at(60, ["running", 0], ["breakdown", 20]);
    let stops = trackStops([], a, b);
    expect(stops).toEqual([{ machine: 1, kind: "breakdown", start: 40, end: null }]);
    const c = at(240, ["running", 0], ["breakdown", 200]);
    stops = trackStops(stops, b, c);
    expect(stops).toHaveLength(1);
    const d = at(270, ["running", 0], ["running", 220]);
    stops = trackStops(stops, c, d);
    expect(stops[0]).toMatchObject({ start: 40, end: 260 });
  });

  it("starts a new interval when a breakdown turns into maintenance", () => {
    let stops = trackStops([], null, at(10, ["breakdown", 1]));
    stops = trackStops(stops, at(10, ["breakdown", 1]), at(20, ["maintenance", 11]));
    expect(stops.map((s) => [s.kind, s.start, s.end])).toEqual([
      ["breakdown", 10, 15],
      ["maintenance", 15, null],
    ]);
  });

  it("draws open stops up to now as shares of the run", () => {
    const [bar] = stopBars(
      [{ machine: 0, kind: "breakdown", start: 600, end: null }],
      900,
      3600,
    );
    expect(bar.left).toBeCloseTo(600 / 3600);
    expect(bar.width).toBeCloseTo(300 / 3600);
    expect(bar.seconds).toBe(300);
  });
});
