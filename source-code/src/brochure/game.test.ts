import { expect, it } from "vitest";
import { makeBreakdownDemo } from "../domain/breakdown-demo";
import {
  advanceSimulation,
  createSimulation,
  defaultConfig,
  runSimulation,
} from "../domain/simulation";
import {
  goodWithoutStop,
  line,
  machineFromSearch,
  moves,
  stopMachine,
  undisturbed,
} from "./game";

it("matches the numbers printed on the brochure and the demo in Scenario Lab", () => {
  const good = runSimulation(stopMachine("hacking", 60)).good;
  expect(goodWithoutStop).toBe(420);
  expect(undisturbed.at(-1)).toBe(420);
  expect(goodWithoutStop - good).toBe(126);
  expect(good).toBe(runSimulation(makeBreakdownDemo(defaultConfig)).good);
});

it("gives the same result when the visitor stops the machine mid-run", () => {
  const before = advanceSimulation(line, createSimulation(line), 137);
  const config = stopMachine("kiln", 138);
  expect(advanceSimulation(config, before, 463)).toEqual(runSimulation(config));
});

it("never makes a stop free and never makes a move harmful", () => {
  for (const { id } of line.machines)
    for (const at of [1, 60, 200, 360]) {
      const good = runSimulation(stopMachine(id, at)).good;
      expect(good).toBeLessThan(goodWithoutStop);
      for (const move of moves)
        expect(
          runSimulation(stopMachine(id, at, move)).good,
        ).toBeGreaterThanOrEqual(good);
    }
});

it("reads the machine from the printed code and ignores anything else", () => {
  expect(machineFromSearch("?m=3")).toBe(2);
  for (const bad of ["", "?m=0", "?m=7", "?m=2.5", "?m=<b>", "?m="])
    expect(machineFromSearch(bad)).toBeNull();
});
