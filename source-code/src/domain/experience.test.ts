import { it, expect } from "vitest";
import { palettes, paletteError, paletteTokens, contrast } from "./appearance";
import { summarizeSimulation } from "./simulation-summary";
import { createSimulation, defaultConfig, runSimulation } from "./simulation";
it("validates every new palette and detects unreadable or malformed custom colors", () => {
  for (const p of Object.values(palettes)) {
    expect(paletteError(p)).toBe("");
    expect(
      contrast(paletteTokens(p)["--theme-button"], p.accent),
    ).toBeGreaterThanOrEqual(4.5);
  }
  expect(
    paletteError({ ...palettes.forest, text: palettes.forest.background }),
  ).not.toBe("");
  expect(paletteError({ ...palettes.forest, accent: "url(evil)" })).not.toBe(
    "",
  );
  expect(paletteError(null!)).not.toBe("");
});
it("reports exact differences, inventory and no percentage for zero baseline production", () => {
  const cfg = { ...structuredClone(defaultConfig), durationMinutes: 1 };
  const state = runSimulation(cfg);
  const summary = summarizeSimulation(cfg, state, state);
  expect(summary.deltaGood).toBe(0);
  expect(summary.deltaScrap).toBe(0);
  expect(summary.balanced).toBe(true);
  expect(summary.introduced).toBe(
    summary.good + summary.scrap + summary.inventory,
  );
  const empty = createSimulation(cfg);
  const zero = summarizeSimulation(cfg, empty, empty);
  expect(zero.deltaPercent).toBeNull();
  expect(zero.yield).toBeNull();
  expect(() => summarizeSimulation(cfg, state, empty)).toThrow();
});
