import { it, expect } from "vitest";
import { randomScenario } from "./random-scenario";
import {
  defaultConfig,
  validateConfig,
  runSimulation,
  conservation,
} from "./simulation";
it("generates bounded inputs without changing machine identity or source; a saved draw is reproducible", () => {
  const source = structuredClone(defaultConfig),
    draws = Array.from({ length: 50 }, () => randomScenario(source));
  expect(source).toEqual(defaultConfig);
  expect(new Set(draws.map((c) => c.seed)).size).toBeGreaterThan(1);
  for (const draw of draws) {
    expect(() => validateConfig(draw)).not.toThrow();
    expect(draw.durationMinutes).toBe(source.durationMinutes);
    expect(draw.machines.map((m) => m.id)).toEqual(
      source.machines.map((m) => m.id),
    );
    expect(draw.scrapRate).toBeGreaterThanOrEqual(
      source.scrapRate * 0.85 - 0.0001,
    );
    expect(draw.scrapRate).toBeLessThanOrEqual(
      source.scrapRate * 1.15 + 0.0001,
    );
    expect(draw.machines.map((m) => m.buffer)).toEqual(
      source.machines.map((m) => m.buffer),
    );
  }
  const short = { ...draws[0], durationMinutes: 1 };
  const result = runSimulation(short);
  expect(result).toEqual(runSimulation(short));
  expect(conservation(result)).toBe(true);
});

it("preserves intentionally disabled production, failures, repairs and zero scrap", () => {
  const source = structuredClone(defaultConfig);
  source.scrapRate = 0;
  source.machines[0] = {
    ...source.machines[0],
    rate: 0,
    mtbfMinutes: 0,
    repairMinutes: 0,
  };
  const draw = randomScenario(source);
  expect(draw.scrapRate).toBe(0);
  expect(draw.machines[0]).toEqual(source.machines[0]);
});
