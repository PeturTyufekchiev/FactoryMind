import { describe, expect, it } from "vitest";
import { exampleStations } from "./example-line";
import { createSimulation, validateConfig, type SimConfig } from "./simulation";

describe("example line for a new company", () => {
  const config: SimConfig = {
    durationMinutes: 60,
    seed: 42,
    scrapRate: 0.02,
    machines: exampleStations.map((station, index) => ({
      id: `station-${index + 1}`,
      ...station,
      visual: "generic",
    })),
  };

  it("is a valid simulator configuration", () => {
    expect(() => validateConfig(config)).not.toThrow();
  });

  it("has one slowest station so the bottleneck is visible", () => {
    const rates = exampleStations.map((station) => station.rate);
    const slowest = Math.min(...rates);
    expect(rates.filter((rate) => rate === slowest)).toHaveLength(1);
    expect(createSimulation(config).machines).toHaveLength(4);
  });
});
