import { validateConfig, type SimConfig } from "./simulation";

/**
 * A company's new reference point, made from a scenario. Only the numbers the
 * lab and the settings form edit are taken over: station speed, buffer, MTBF,
 * repair time, shift length, scrap rate and seed. The line itself (stations,
 * order, positions, conveyors, equipment) stays as the company set it up, and a
 * planned demo breakdown never becomes part of normal operation.
 */
export function baselineFromScenario(
  current: SimConfig,
  scenario: SimConfig,
): SimConfig {
  const byId = new Map(scenario.machines.map((m) => [m.id, m]));
  const next: SimConfig = {
    ...current,
    durationMinutes: scenario.durationMinutes,
    scrapRate: scenario.scrapRate,
    seed: scenario.seed,
    machines: current.machines.map((machine) => {
      const source = byId.get(machine.id);
      return source
        ? {
            ...machine,
            rate: source.rate,
            buffer: source.buffer,
            mtbfMinutes: source.mtbfMinutes,
            repairMinutes: source.repairMinutes,
          }
        : machine;
    }),
  };
  delete next.scenarioBreakdown;
  validateConfig(next);
  return next;
}

/** Whether saving this scenario would change the company's baseline at all. */
export function changesBaseline(current: SimConfig, scenario: SimConfig) {
  try {
    return (
      JSON.stringify(baselineFromScenario(current, scenario)) !==
      JSON.stringify(current)
    );
  } catch {
    return false;
  }
}

/**
 * Reminder to set the company baseline. It shows after each of the first
 * runs, then rests and comes back until the baseline is set. Each "not now"
 * rests longer: 3 days, a week, two weeks, then every four weeks.
 */
export const BASELINE_REMINDER_RUNS = 6;
const DAY = 24 * 60 * 60 * 1000;
export const BASELINE_REMINDER_PAUSES = [3 * DAY, 7 * DAY, 14 * DAY, 28 * DAY];

export interface ReminderMemory {
  runs: number;
  /** How many times the reminder was put off, by the user or after the first runs. */
  pauses: number;
  /** Epoch ms; hidden until then. */
  hiddenUntil: number;
}

export const freshReminder: ReminderMemory = { runs: 0, pauses: 0, hiddenUntil: 0 };

function pause(memory: ReminderMemory, now: number): ReminderMemory {
  const wait =
    BASELINE_REMINDER_PAUSES[Math.min(memory.pauses, BASELINE_REMINDER_PAUSES.length - 1)];
  return { ...memory, pauses: memory.pauses + 1, hiddenUntil: now + wait };
}

/** A run finished. After the first runs the reminder takes its first rest. */
export function reminderAfterRun(memory: ReminderMemory, now: number): ReminderMemory {
  const next = { ...memory, runs: memory.runs + 1 };
  return next.runs === BASELINE_REMINDER_RUNS + 1 && memory.pauses === 0
    ? pause(next, now)
    : next;
}

/** "Don't remind me now". */
export function reminderPutOff(memory: ReminderMemory, now: number): ReminderMemory {
  return pause(memory, now);
}

export function baselineReminderDue(
  memory: ReminderMemory,
  baselineSet: boolean,
  now: number,
) {
  return !baselineSet && memory.runs >= 1 && now >= memory.hiddenUntil;
}

export interface BaselineDifference {
  label: string;
  from: number;
  to: number;
}

const MACHINE_LABELS = {
  rate: "капацитет",
  buffer: "буфер",
  mtbfMinutes: "MTBF",
  repairMinutes: "ремонт",
} as const;

/** Which numbers differ between two baselines, in words people read. */
export function baselineDifferences(
  before: SimConfig,
  after: SimConfig,
): BaselineDifference[] {
  const out: BaselineDifference[] = [];
  const add = (label: string, from: number, to: number) => {
    if (from !== to) out.push({ label, from, to });
  };
  add("Планирано време · мин.", before.durationMinutes, after.durationMinutes);
  add(
    "Брак · %",
    Math.round(before.scrapRate * 1000) / 10,
    Math.round(after.scrapRate * 1000) / 10,
  );
  add("Seed", before.seed, after.seed);
  const previous = new Map(before.machines.map((m) => [m.id, m]));
  for (const machine of after.machines) {
    const old = previous.get(machine.id);
    if (!old) continue;
    for (const key of Object.keys(MACHINE_LABELS) as Array<keyof typeof MACHINE_LABELS>)
      add(`${machine.name} · ${MACHINE_LABELS[key]}`, old[key], machine[key]);
  }
  return out;
}
