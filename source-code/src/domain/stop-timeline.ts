import type { SimState } from "./simulation";

export type StopKind = "breakdown" | "maintenance";

export interface StopInterval {
  machine: number;
  kind: StopKind;
  /** Simulation second the stop began. */
  start: number;
  /** Simulation second it ended; null while it lasts. */
  end: number | null;
}

/**
 * Builds the list of stops from what the simulator shows, one observation at a
 * time. The screen advances several simulated seconds per frame, so the times
 * come from each machine's own count of stopped seconds: what accrued since the
 * previous observation belongs to the start or the end of the stop. Only when
 * a stop changes kind within one frame is the midpoint used. This only draws
 * the picture: totals still come from the simulation.
 */
export function trackStops(
  stops: readonly StopInterval[],
  previous: SimState | null,
  state: SimState,
): StopInterval[] {
  const now = state.seconds;
  const before = previous && previous.seconds <= now ? previous : null;
  const since = before?.seconds ?? now;
  const midpoint = Math.round((since + now) / 2);
  const next = stops.map((stop) => ({ ...stop }));
  state.machines.forEach((machine, index) => {
    const kind: StopKind | null =
      machine.state === "breakdown" || machine.state === "maintenance"
        ? machine.state
        : null;
    const accrued = Math.max(
      0,
      machine.downSeconds - (before?.machines[index]?.downSeconds ?? machine.downSeconds),
    );
    const open = next.find((stop) => stop.machine === index && stop.end === null);
    if (open && open.kind === kind) return;
    if (open)
      open.end = Math.max(open.start, kind ? midpoint : Math.min(now, since + accrued));
    if (kind)
      next.push({
        machine: index,
        kind,
        start: open ? midpoint : Math.max(since, now - accrued),
        end: null,
      });
  });
  return next;
}

/** Bars to draw: open stops run to `now`; positions are shares of `duration`. */
export function stopBars(
  stops: readonly StopInterval[],
  now: number,
  duration: number,
) {
  if (duration <= 0) return [];
  return stops.map((stop) => {
    const end = Math.min(duration, stop.end ?? now);
    const start = Math.min(stop.start, end);
    return {
      ...stop,
      left: start / duration,
      width: Math.max((end - start) / duration, 0.004),
      seconds: end - start,
    };
  });
}
