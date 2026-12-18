import { describe, it, expect, vi } from "vitest";
import { lumosFactory, validateFactoryProfile } from "./factories";
import {
  applyLayout,
  lineGeometry,
  layoutOptions,
  moveMachine,
  moveMachines,
  normalizeBuffers,
  readLayoutSettings,
  settingsFromProfile,
} from "./layout";
import { conservation, runSimulation } from "./simulation";
describe("client-configured line layout", () => {
  it("lays out every supported station count with finite, distinct ordered positions", () => {
    for (const layout of layoutOptions)
      for (let n = 2; n <= 20; n++) {
        const g = lineGeometry(n, layout.id);
        expect(g.positions).toHaveLength(n);
        expect(g.routes).toHaveLength(n - 1);
        expect(new Set(g.positions.map((p) => `${p.x},${p.y}`)).size).toBe(n);
        for (const p of [...g.positions, ...g.routes.flat()]) {
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(g.width);
          expect(p.y).toBeLessThan(g.height);
        }
      }
    const u = lineGeometry(6, "u-shaped");
    expect(u.positions[3].x).toBeGreaterThan(u.positions[4].x);
    expect(u.positions[5].y).toBeGreaterThan(u.positions[0].y);
  });
  it("moves several picked machines as one block in their own order", () => {
    const source = structuredClone(lumosFactory.baseline.machines);
    const ids = source.map((m) => m.id);
    expect(moveMachines(source, [4, 1], 0).map((m) => m.id)).toEqual([
      ids[1],
      ids[4],
      ids[0],
      ids[2],
      ids[3],
      ids[5],
    ]);
    expect(moveMachines(source, [0, 2], 4).map((m) => m.id)).toEqual([
      ids[1],
      ids[3],
      ids[4],
      ids[0],
      ids[2],
      ids[5],
    ]);
    // Dropping on a picked machine changes nothing.
    expect(moveMachines(source, [1, 3], 3).map((m) => m.id)).toEqual(ids);
    const moved = moveMachines(source, [5], 0);
    expect(moved.map((m) => m.id)).toEqual(
      moveMachine(source, 5, 0).map((m) => m.id),
    );
    expect(moved[5].buffer).toBe(0);
  });
  it("preserves machine identity and rates while moving the output into the line", () => {
    const source = structuredClone(lumosFactory.baseline.machines);
    const moved = moveMachine(source, 5, 0);
    expect(moved.map((m) => m.id)).toEqual([
      source[5].id,
      ...source.slice(0, 5).map((m) => m.id),
    ]);
    expect(moved[0].rate).toBe(source[5].rate);
    expect(moved[0].buffer).toBe(10);
    expect(moved[5].buffer).toBe(0);
    expect(source[5].buffer).toBe(0);
    const settings = settingsFromProfile(lumosFactory);
    settings.machines = moved;
    settings.layout = "u-shaped";
    expect(
      conservation(runSimulation(applyLayout(lumosFactory, settings).baseline)),
    ).toBe(true);
  });
  it("keeps observations untouched when editing a model and roundtrips the JSON layout", () => {
    const settings = settingsFromProfile(lumosFactory);
    settings.layout = "vertical";
    settings.machines = normalizeBuffers(settings.machines.slice(0, 3));
    settings.product = "Тестови LED";
    const profile = applyLayout(lumosFactory, settings);
    expect(profile.datasets).toEqual(lumosFactory.datasets);
    expect(profile.source).toEqual(lumosFactory.source);
    expect(lumosFactory.baseline.machines).toHaveLength(6);
    expect(
      validateFactoryProfile(JSON.parse(JSON.stringify(profile))).layout,
    ).toBe("vertical");
    expect(() =>
      applyLayout(lumosFactory, { ...settings, layout: "unknown" as never }),
    ).toThrow();
  });
  it("rejects invalid buffers and malformed saved overrides without crashing startup", () => {
    const settings = settingsFromProfile(lumosFactory);
    settings.machines[0].buffer = NaN;
    expect(() => applyLayout(lumosFactory, settings)).toThrow();
    vi.stubGlobal("localStorage", {
      getItem: () => JSON.stringify({ "lumos-led": { layout: "invalid" } }),
    });
    try {
      expect(readLayoutSettings("test", [lumosFactory])).toEqual({});
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
