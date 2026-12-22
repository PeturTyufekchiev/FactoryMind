import { describe, it, expect, vi } from "vitest";
import {
  advanceSimulation,
  createSimulation,
  defaultConfig,
  runSimulation,
  conservation,
  inTransit,
  validateConfig,
} from "./simulation";
import {
  applyLayout,
  settingsFromProfile,
  syncGridTransport,
  gridPositions,
} from "./layout";
import { lumosFactory, validateFactoryProfile } from "./factories";
import {
  appearanceKey,
  readAppearance,
  readCustomPalette,
  palettes,
} from "./appearance";
function config(length = 0) {
  return {
    ...structuredClone(defaultConfig),
    durationMinutes: 2,
    scrapRate: 0,
    machines: [
      {
        id: "a",
        name: "A",
        rate: 60,
        buffer: 5,
        mtbfMinutes: 0,
        repairMinutes: 0,
        transport: { lengthMeters: length, speedMetersPerMinute: 60 },
      },
      {
        id: "b",
        name: "B",
        rate: 60,
        buffer: 0,
        mtbfMinutes: 0,
        repairMinutes: 0,
      },
    ],
  };
}
describe("finite conveyor transport", () => {
  it("zero length exactly preserves the existing no-transport model", () => {
    const a = config(),
      b = config();
    delete b.machines[0].transport;
    expect(runSimulation(a)).toEqual(runSimulation(b));
  });
  it("respects travel time and conserves in-flight inventory until the horizon", () => {
    const c = config(3);
    let state = createSimulation(c);
    state = advanceSimulation(c, state, 1);
    expect(inTransit(state)).toBe(1);
    expect(state.good).toBe(0);
    expect(conservation(state)).toBe(true);
    state = advanceSimulation(c, state, 3);
    expect(state.good).toBe(0);
    state = advanceSimulation(c, state, 1);
    expect(state.good).toBe(1);
    expect(conservation(state)).toBe(true);
    expect(runSimulation(config(30)).good).toBeLessThan(runSimulation(c).good);
  });
  it("never exceeds capacity, even with long travel, downtime and high rates", () => {
    const c = config(20);
    c.machines[0].rate = 600;
    c.machines[0].buffer = 3;
    c.machines[1].mtbfMinutes = 0.1;
    c.machines[1].repairMinutes = 0.1;
    let state = createSimulation(c);
    for (let i = 0; i < 120; i++) {
      state = advanceSimulation(c, state);
      expect(conservation(state)).toBe(true);
      expect(state.buffers[0] + inTransit(state)).toBeLessThanOrEqual(3);
      expect(state.buffers[0]).toBeGreaterThanOrEqual(0);
      expect(inTransit(state)).toBeGreaterThanOrEqual(0);
    }
    expect(inTransit(state)).toBeGreaterThan(0);
  });
  it("is deterministic, chunk invariant and rejects invalid transport", () => {
    const c = config(5);
    const once = runSimulation(c);
    expect(
      advanceSimulation(c, advanceSimulation(c, createSimulation(c), 50), 70),
    ).toEqual(once);
    expect(runSimulation(c)).toEqual(once);
    c.machines[0].transport!.speedMetersPerMinute = 0;
    expect(() => validateConfig(c)).toThrow();
  });
});
describe("grid model and personal workspace settings", () => {
  it("moving a machine changes distance and output without changing process order", () => {
    const settings = settingsFromProfile(lumosFactory);
    settings.layout = "grid";
    settings.machines = settings.machines
      .slice(0, 2)
      .map((m, i) => ({
        ...m,
        position: { col: i, row: 0 },
        rate: 60,
        buffer: i ? 0 : 50,
        mtbfMinutes: 0,
        repairMinutes: 0,
      }));
    settings.gridMetersPerCell = 10;
    let p = applyLayout(lumosFactory, settings);
    p.baseline.durationMinutes = 1;
    const short = runSimulation(p.baseline);
    settings.machines[1].position = { col: 8, row: 0 };
    const longProfile = applyLayout(lumosFactory, settings);
    longProfile.baseline.durationMinutes = 1;
    const long = runSimulation(longProfile.baseline);
    expect(longProfile.baseline.machines[0].transport!.lengthMeters).toBe(80);
    expect(long.good).toBeLessThan(short.good);
    expect(conservation(long)).toBe(true);
    expect(longProfile.baseline.machines.map((m) => m.id)).toEqual(
      p.baseline.machines.map((m) => m.id),
    );
    expect(
      validateFactoryProfile(JSON.parse(JSON.stringify(longProfile))),
    ).toEqual(longProfile);
  });
  it("preserves explicit lengths and refuses invalid scale or occupied imported cells", () => {
    const machines = syncGridTransport(lumosFactory.baseline.machines, 1);
    machines[0].transport = {
      distanceMode: "manual",
      lengthMeters: 45,
      speedMetersPerMinute: 30,
    };
    expect(syncGridTransport(machines, 2)[0].transport!.lengthMeters).toBe(45);
    expect(() => syncGridTransport(machines, 0)).toThrow();
    expect(
      new Set(gridPositions(machines).map((p) => `${p.col}:${p.row}`)).size,
    ).toBe(machines.length);
    const settings = settingsFromProfile(lumosFactory);
    settings.layout = "grid";
    const profile = applyLayout(lumosFactory, settings);
    profile.baseline.machines[1].position =
      profile.baseline.machines[0].position;
    expect(() => validateFactoryProfile(profile)).toThrow();
  });
  it("isolates workspace and account appearance and migrates the old preference once", () => {
    const map = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
    });
    try {
      map.set(appearanceKey("design", "one"), "precision");
      expect(readAppearance("design", "one", "lumos")).toBe("precision");
      map.set(appearanceKey("design", "one", "pack"), "forest");
      expect(readAppearance("design", "one", "lumos")).toBe("precision");
      expect(readAppearance("design", "one", "pack")).toBe("forest");
      expect(readAppearance("design", "two", "lumos")).toBeNull();
      map.set(
        appearanceKey("palette", "one", "lumos"),
        JSON.stringify(palettes.coral),
      );
      expect(readCustomPalette("one", "pack")).toEqual(palettes.forest);
      expect(readCustomPalette("one", "lumos")).toEqual(palettes.coral);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
