import { it, expect } from "vitest";
import { advanceToFailure } from "./simulation-guidance";
import {
  defaultConfig,
  createSimulation,
  advanceSimulation,
  conservation,
} from "./simulation";
it("stops at the first failure tick, conserves product and allows repair to continue", () => {
  const config = structuredClone(defaultConfig);
  config.machines[0].mtbfMinutes = 0.000001;
  const first = advanceToFailure(config, createSimulation(config), 300);
  expect(first.seconds).toBe(1);
  expect(first.machines[0].failures).toBe(1);
  expect(conservation(first)).toBe(true);
  const remaining = first.machines[0].repairRemaining;
  const resumed = advanceToFailure(config, first, 1);
  expect(resumed.seconds).toBe(2);
  expect(resumed.machines[0].repairRemaining).toBe(remaining - 1);
});
it("matches ordinary advancement when failures are disabled", () => {
  const config = structuredClone(defaultConfig);
  config.machines.forEach((m) => (m.mtbfMinutes = 0));
  const state = createSimulation(config);
  expect(advanceToFailure(config, state, 120)).toEqual(
    advanceSimulation(config, state, 120),
  );
});
