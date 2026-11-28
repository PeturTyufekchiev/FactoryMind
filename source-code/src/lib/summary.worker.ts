import {
  runSimulation,
  type SimConfig,
  type SimState,
} from "../domain/simulation";
import { summarizeSimulation } from "../domain/simulation-summary";
self.onmessage = (
  event: MessageEvent<{
    config: SimConfig;
    baseline: SimConfig;
    actual: SimState;
  }>,
) => {
  try {
    const { config, baseline, actual } = event.data;
    const base = runSimulation({
      ...structuredClone(baseline),
      durationMinutes: config.durationMinutes,
      seed: config.seed,
    });
    self.postMessage({
      base,
      summary: summarizeSimulation(config, actual, base),
    });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
