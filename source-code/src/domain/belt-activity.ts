import type { MachineState, SimState } from "./simulation";

/** Whether a machine in this state can put product on the belt after it. */
export function machineFeeds(state: MachineState) {
  return state !== "breakdown" && state !== "maintenance";
}

export interface BeltMemory {
  seconds: number;
  processed: number[];
  /** Simulation second when each machine last passed product on. */
  lastMove: number[];
}

/**
 * Which machines work and which belts carry product right now. A machine that
 * waits a moment between two units still counts as working. A belt moves while the machine before it
 * keeps passing product on, or while product is still travelling on a conveyor.
 * When a machine breaks down, the stations after it work off what is left and
 * then go still one by one down the line. Only reads the simulation state.
 */
export function beltActivity(
  previous: BeltMemory | null,
  state: SimState,
  rates: readonly number[],
): { memory: BeltMemory; active: boolean[]; working: boolean[] } {
  const fresh = !previous || state.seconds < previous.seconds;
  const lastMove = state.machines.map((machine, i) => {
    if (fresh) return machine.processed > 0 ? state.seconds : -Infinity;
    return machine.processed > (previous.processed[i] ?? 0)
      ? state.seconds
      : (previous.lastMove[i] ?? -Infinity);
  });
  const working = state.machines.map((machine, i) => {
    if (!machineFeeds(machine.state)) return false;
    // Before the first second the line is shown ready, as before.
    if (state.seconds === 0) return true;
    const rate = rates[i] ?? 0;
    if (rate <= 0) return false;
    // A slow station passes a unit only every so often: allow two cycles.
    const grace = Math.max(2, Math.ceil((2 * 60) / rate));
    return state.seconds - lastMove[i] <= grace;
  });
  const active = working
    .slice(0, -1)
    .map((works, i) => works || (state.transit?.[i]?.inFlight ?? 0) > 0);
  return {
    memory: {
      seconds: state.seconds,
      processed: state.machines.map((m) => m.processed),
      lastMove,
    },
    active,
    working,
  };
}
