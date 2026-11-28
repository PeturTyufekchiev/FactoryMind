import { validateConfig, type SimConfig } from "./simulation";
/** Correlated exploration around this factory's assumptions, not calibrated measurements. */
export function randomScenario(baseline: SimConfig): SimConfig {
  validateConfig(baseline);
  const next = structuredClone(baseline);
  const between = (min: number, max: number) =>
    min + Math.random() * (max - min);
  const load = between(0.95, 1.05),
    reliability = between(0.9, 1.1);
  const scaled = (value: number, factor: number, min: number, max: number) =>
    value === 0
      ? 0
      : Math.min(max, Math.max(min, Math.round(value * factor * 100) / 100));
  next.seed = crypto.getRandomValues(new Uint32Array(1))[0];
  next.scrapRate = Math.min(
    1,
    Math.round(baseline.scrapRate * between(0.85, 1.15) * 10000) / 10000,
  );
  next.machines = next.machines.map((m) => ({
    ...m,
    rate: scaled(m.rate, load * between(0.97, 1.03), 0.01, 10000),
    // Buffer sizes are installed equipment, not random operating noise.
    buffer: m.buffer,
    mtbfMinutes: scaled(
      m.mtbfMinutes,
      reliability * between(0.97, 1.03),
      0.01,
      Number.MAX_SAFE_INTEGER,
    ),
    repairMinutes: scaled(m.repairMinutes, between(0.9, 1.1), 0.01, 1440),
  }));
  validateConfig(next);
  return next;
}
