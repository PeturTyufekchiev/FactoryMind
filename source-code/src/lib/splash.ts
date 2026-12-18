/**
 * Coordinates the first-load splash with page motion: while the logo flies to
 * the sidebar, card entrances are paused and KPI odometers wait, so they play
 * once the workspace is actually visible.
 */
const ACTIVE_CLASS = "splash-active";
let queued: (() => void)[] | null = null;

export function beginSplash() {
  queued = [];
  document.documentElement.classList.add(ACTIVE_CLASS);
}

export function endSplash() {
  document.documentElement.classList.remove(ACTIVE_CLASS);
  const waiting = queued ?? [];
  queued = null;
  waiting.forEach((run) => run());
}

/** Runs now, or right after the splash if one is playing. */
export function afterSplash(run: () => void) {
  if (queued) queued.push(run);
  else run();
}
