import {
  MAX_RATE,
  runSimulation,
  validateConfig,
  type SimConfig,
} from "./simulation";
export interface OptimizationOptions {
  objective: "output" | "downtime" | "scrap";
  rateIncrease: number;
  repairReduction: number;
  repetitions: number;
  budget: number;
  capacityCost: number;
  repairCost: number;
  minimumGood: number;
}
export interface CandidateResult {
  name: string;
  changes: string[];
  config: SimConfig;
  investment: number;
  good: number;
  minimumGood: number;
  maximumGood: number;
  deviation: number;
  scrap: number;
  downtimeMinutes: number;
  seeds: number[];
}
export function optimizeScenarios(
  base: SimConfig,
  options: OptimizationOptions,
) {
  validateConfig(base);
  for (const v of Object.values(options))
    if (typeof v === "number" && (!Number.isFinite(v) || v < 0))
      throw Error("Невалидни ограничения.");
  if (
    options.rateIncrease > 1 ||
    options.repairReduction > 1 ||
    !Number.isInteger(options.repetitions) ||
    options.repetitions < 2 ||
    options.repetitions > 10
  )
    throw Error("Повторенията са между 2 и 10; промените са до 100%.");
  const levers = base.machines
    .flatMap((machine, index) => [
      {
        index,
        kind: "capacity" as const,
        cost: options.capacityCost,
        label: `${machine.name}: капацитет +${Math.round(options.rateIncrease * 100)}%`,
      },
      {
        index,
        kind: "repair" as const,
        cost: options.repairCost,
        label: `${machine.name}: ремонт −${Math.round(options.repairReduction * 100)}%`,
      },
    ])
    .filter((l) =>
      l.kind === "capacity"
        ? options.rateIncrease > 0
        : options.repairReduction > 0,
    );
  const alternatives = [
    { changes: [] as typeof levers, cost: 0 },
    ...levers.map((l) => ({ changes: [l], cost: l.cost })),
  ];
  for (let i = 0; i < levers.length; i++)
    for (let j = i + 1; j < levers.length; j++)
      alternatives.push({
        changes: [levers[i], levers[j]],
        cost: levers[i].cost + levers[j].cost,
      });
  const feasible = alternatives.filter((a) => a.cost <= options.budget);
  if (
    feasible.length > 200 ||
    feasible.length *
      options.repetitions *
      base.durationMinutes *
      60 *
      base.machines.length >
      40000000
  )
    throw Error(
      "Експериментът е твърде голям. Намалете периода, повторенията или броя машини.",
    );
  const seeds = Array.from(
    { length: options.repetitions },
    (_, i) => (base.seed + Math.imul(i, 2654435761)) >>> 0,
  );
  const evaluated = feasible.map((alternative) => {
    const config = structuredClone(base);
    for (const l of alternative.changes) {
      if (l.kind === "capacity")
        config.machines[l.index].rate = Math.min(
          MAX_RATE,
          config.machines[l.index].rate * (1 + options.rateIncrease),
        );
      else
        config.machines[l.index].repairMinutes *= 1 - options.repairReduction;
    }
    validateConfig(config);
    const runs = seeds.map((seed) => runSimulation({ ...config, seed }));
    const mean = (key: "good" | "scrap" | "affectedSeconds") =>
      runs.reduce((sum, r) => sum + r[key], 0) / runs.length;
    const good = mean("good");
    return {
      name: alternative.changes.length
        ? alternative.changes.map((l) => l.label).join(" + ")
        : "Базов сценарий",
      changes: alternative.changes.map((l) => l.label),
      config,
      investment: alternative.cost,
      good,
      minimumGood: Math.min(...runs.map((r) => r.good)),
      maximumGood: Math.max(...runs.map((r) => r.good)),
      deviation: Math.sqrt(
        runs.reduce((sum, r) => sum + (r.good - good) ** 2, 0) / runs.length,
      ),
      scrap: mean("scrap"),
      downtimeMinutes: mean("affectedSeconds") / 60,
      seeds,
    } satisfies CandidateResult;
  });
  const baseline = evaluated.find((c) => !c.changes.length)!;
  const ranked = evaluated
    .filter((c) => c.minimumGood >= options.minimumGood)
    .sort((a, b) =>
      options.objective === "downtime"
        ? a.downtimeMinutes - b.downtimeMinutes || b.good - a.good
        : options.objective === "scrap"
          ? a.scrap - b.scrap || b.good - a.good
          : b.good - a.good || a.investment - b.investment,
    );
  return {
    configuration: structuredClone(base),
    baseline,
    ranked,
    evaluated: evaluated.length,
    excludedByBudget: alternatives.length - feasible.length,
    options,
  };
}
