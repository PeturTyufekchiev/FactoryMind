import { useEffect, useState } from "react";

/** Equal content whatever the key order: the database returns its own. */
export const sameJson = (a: unknown, b: unknown) => {
  const text = (v: unknown) =>
    JSON.stringify(v, (_, x) =>
      plain(x)
        ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1)))
        : x,
    );
  return text(a) === text(b);
};
const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** What is typed stays when newer saved data comes in; only what changed there replaces it. */
export function rebase<T extends object>(draft: T, before: T, now: T): T {
  const next = { ...draft } as Record<string, unknown>,
    old = before as Record<string, unknown>,
    fresh = now as Record<string, unknown>;
  for (const key of new Set([...Object.keys(old), ...Object.keys(fresh)]))
    if (!sameJson(old[key], fresh[key]))
      next[key] =
        plain(next[key]) && plain(old[key]) && plain(fresh[key])
          ? rebase(next[key], old[key], fresh[key])
          : fresh[key];
  return next as T;
}

/** Forms someone left with unsaved work in them. shortcut: gone after a reload, move to storage if that starts to hurt. */
const left = new Map<string, { draft: object; base: object }>();

/**
 * A form over saved data that may be refreshed while someone types. `saved` keeps its identity while unchanged.
 * With `keep`, what is unsaved waits for the person to come back to the page; name the person in it.
 */
export function useDraft<T extends object>(saved: T, keep = "") {
  const [draft, setDraft] = useState(() => {
      const held = left.get(keep) as { draft: T; base: T } | undefined;
      return held ? rebase(held.draft, held.base, saved) : saved;
    }),
    [base, setBase] = useState(saved);
  if (base !== saved) {
    setBase(saved);
    setDraft(rebase(draft, base, saved));
  }
  const changed = !sameJson(draft, saved);
  useEffect(() => {
    if (!keep) return;
    if (changed) left.set(keep, { draft, base: saved });
    else left.delete(keep);
  }, [keep, changed, draft, saved]);
  return [draft, setDraft, changed] as const;
}
