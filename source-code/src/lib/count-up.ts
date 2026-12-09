/**
 * Visual count-up for figures that are already rendered. The DOM text is only
 * animated on screen; the final frame restores the exact original string, and the
 * animation stops at once if React replaces the text while it runs.
 */
export interface CountTarget {
  prefix: string;
  suffix: string;
  value: number;
  decimals: number;
  groupSeparator: string | null;
}

const NUMBER_PATTERN = /-?\d{1,3}(?:[   ]\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?/;

export function parseCountTarget(text: string): CountTarget | null {
  const match = NUMBER_PATTERN.exec(text);
  if (!match) return null;
  const raw = match[0];
  const groupSeparator = raw.match(/[   ]/)?.[0] ?? null;
  const [whole, fraction = ""] = raw.replace(/[   ]/g, "").split(",");
  const value = Number(`${whole}.${fraction || "0"}`);
  if (!Number.isFinite(value)) return null;
  return {
    prefix: text.slice(0, match.index),
    suffix: text.slice(match.index + raw.length),
    value,
    decimals: fraction.length,
    groupSeparator,
  };
}

export function formatCountFrame(target: CountTarget, current: number) {
  const fixed = Math.abs(current).toFixed(target.decimals);
  const [whole, fraction] = fixed.split(".");
  const grouped = target.groupSeparator
    ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, target.groupSeparator)
    : whole;
  const sign = current < 0 ? "-" : "";
  return `${target.prefix}${sign}${grouped}${fraction ? `,${fraction}` : ""}${target.suffix}`;
}

/** Ease-out so the figure slows down as it approaches the real value. */
function easeOut(progress: number) {
  return 1 - Math.pow(1 - progress, 3);
}

export function countUp(node: Text, durationMs = 1100) {
  const original = node.nodeValue ?? "";
  const target = parseCountTarget(original);
  if (!target || target.value === 0) return () => undefined;

  let frame = 0;
  let written = formatCountFrame(target, 0);
  node.nodeValue = written;
  const start = performance.now();

  const step = (now: number) => {
    if (node.nodeValue !== written) return; // React rendered a new value.
    const progress = Math.min(1, (now - start) / durationMs);
    written =
      progress < 1
        ? formatCountFrame(target, target.value * easeOut(progress))
        : original;
    node.nodeValue = written;
    if (progress < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(frame);
    if (node.nodeValue === written) node.nodeValue = original;
  };
}
