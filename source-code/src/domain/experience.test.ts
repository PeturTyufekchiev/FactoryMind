import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  palettes,
  paletteCounterparts,
  paletteError,
  paletteFor,
  paletteTokens,
  normalizeDesign,
  contrast,
} from "./appearance";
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
it("gives every ready palette a readable light and dark version", () => {
  for (const id of Object.keys(palettes)) {
    const other = paletteCounterparts[id];
    expect(paletteError(other)).toBe("");
    expect(
      contrast(paletteTokens(other)["--theme-button"], other.accent),
    ).toBeGreaterThanOrEqual(4.5);
    const light = paletteFor(id, "light")!,
      dark = paletteFor(id, "dark")!;
    expect(contrast(light.background, "#ffffff")).toBeLessThan(
      contrast(dark.background, "#ffffff"),
    );
  }
});
it("keeps good, warning and bad readable on every palette, also a dark one under the light theme", () => {
  for (const p of [...Object.values(palettes), ...Object.values(paletteCounterparts)]) {
    const tokens = paletteTokens(p);
    for (const name of ["--good", "--warn", "--bad"] as const)
      for (const ground of [p.background, p.surface, p.sidebar])
        expect(contrast(tokens[name], ground)).toBeGreaterThanOrEqual(4.5);
  }
});
it("lets the boot script restore every ready palette", () => {
  const boot = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  for (const id of Object.keys(palettes)) expect(boot).toContain(`"${id}"`);
});
it("opens a saved, replaced palette as its successor", () => {
  expect(normalizeDesign("rose")).toBe("coral");
  expect(normalizeDesign("amber")).toBe("onyx");
  expect(normalizeDesign("forest")).toBe("forest");
  for (const old of ["amber", "midnight", "rose", "copper", "olive"])
    expect(palettes[normalizeDesign(old)]).toBeDefined();
});
