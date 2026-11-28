import {
  inTransit,
  workInProgress,
  conservation,
  type SimConfig,
  type SimState,
} from "./simulation";
export function summarizeSimulation(
  config: SimConfig,
  actual: SimState,
  baseline: SimState,
) {
  if (actual.seconds !== baseline.seconds)
    throw Error("Сравнението изисква еднакъв симулационен период.");
  const total = actual.good + actual.scrap;
  const delta = actual.good - baseline.good;
  const ranked = config.machines
    .map((m, i) => ({
      id: m.id,
      name: m.name,
      failures: actual.machines[i].failures,
      downMinutes: actual.machines[i].downSeconds / 60,
    }))
    .sort((a, b) => b.downMinutes - a.downMinutes);
  return {
    good: actual.good,
    scrap: actual.scrap,
    total,
    yield: total ? actual.good / total : null,
    inventory: workInProgress(actual),
    inTransit: inTransit(actual),
    introduced: actual.introduced,
    balanced: conservation(actual),
    failures: ranked.reduce((sum, m) => sum + m.failures, 0),
    affectedMinutes: actual.affectedSeconds / 60,
    deltaGood: delta,
    deltaPercent: baseline.good ? delta / baseline.good : null,
    deltaScrap: actual.scrap - baseline.scrap,
    deltaDowntimeMinutes:
      (actual.affectedSeconds - baseline.affectedSeconds) / 60,
    ranked,
  };
}
