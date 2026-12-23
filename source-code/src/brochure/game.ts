import {
  advanceSimulation,
  createSimulation,
  defaultConfig,
  runSimulation,
  type SimConfig,
  type SimState,
} from "../domain/simulation";

export const REPAIR_MINUTES = 3;
/** The clock waits here until the visitor stops the machine, so the repair always fits in the run. */
export const LAST_STOP_SECOND = 360;

/** Same line and length as the breakdown demo in Scenario Lab, without random failures. */
export const line: SimConfig = {
  ...defaultConfig,
  durationMinutes: 10,
  machines: defaultConfig.machines.map((m) => ({ ...m, mtbfMinutes: 0 })),
};
export const TOTAL_SECONDS = line.durationMinutes * 60;
export const goodWithoutStop = runSimulation(line).good;

/** Good units at every second of the undisturbed run, for the live comparison. */
export const undisturbed: number[] = [0];
for (let state = createSimulation(line); state.seconds < TOTAL_SECONDS; ) {
  state = advanceSimulation(line, state);
  undisturbed.push(state.good);
}

export type Move = "repair" | "buffer" | "speed";
export const moves: Move[] = ["repair", "speed", "buffer"];

export function stopMachine(
  machineId: string,
  atSecond: number,
  move?: Move,
): SimConfig {
  return {
    ...line,
    machines: line.machines.map((m, i) => ({
      ...m,
      rate: move === "speed" && m.id === machineId ? m.rate * 1.2 : m.rate,
      buffer:
        move === "buffer" && i < line.machines.length - 1
          ? m.buffer * 2
          : m.buffer,
    })),
    scenarioBreakdown: {
      machineId,
      atSecond,
      repairMinutes: move === "repair" ? REPAIR_MINUTES / 2 : REPAIR_MINUTES,
    },
  };
}

export function waiting(state: SimState) {
  const count = (kind: string) =>
    state.machines.filter((m) => m.state === kind).length;
  return { blocked: count("blocked"), starved: count("starved") };
}
