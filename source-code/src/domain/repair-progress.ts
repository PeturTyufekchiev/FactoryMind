import type { MachineRuntime } from "./simulation";

/** Seconds until a stopped machine works again, or null when it is not stopped. */
export function downRemaining(machine: MachineRuntime): number | null {
  if (machine.state === "breakdown") return machine.repairRemaining;
  if (machine.state === "maintenance") return machine.maintenanceRemaining;
  return null;
}

/**
 * Length of each machine's current stop, remembered from the moment it began, so
 * a progress ring can fill up. The simulation only keeps the time left; the start
 * value is the largest time left seen during this stop (a longer new stop resets it).
 */
export function trackDownTotals(
  previous: readonly number[],
  machines: readonly MachineRuntime[],
): number[] {
  return machines.map((machine, index) => {
    const left = downRemaining(machine);
    if (left === null) return 0;
    return Math.max(previous[index] ?? 0, left + 1);
  });
}

/** Share of the stop already behind, from 0 to 1. */
export function downProgress(left: number, total: number) {
  return total > 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0;
}

export function formatCountdown(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
