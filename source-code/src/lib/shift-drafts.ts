import {
  isBlankPeriod,
  isUntouched,
  nameOf,
  type ManualPeriods,
} from "../domain/manual-entry";

/**
 * Shifts that are still running or not fully filled in. They stay in this
 * browser, apart from the factory's data, until they are loaded, finished and
 * added — then the draft is removed.
 */
export interface ShiftDraft {
  id: string;
  saved: string;
  periods: ManualPeriods;
}

const key = (owner: string, workspace: string) =>
  `factorymind.shift-drafts.${owner}.${workspace}`;

function isDraft(value: unknown): value is ShiftDraft {
  const d = value as ShiftDraft;
  return (
    !!d &&
    typeof d.id === "string" &&
    typeof d.saved === "string" &&
    Array.isArray(d.periods?.before?.shifts) &&
    Array.isArray(d.periods?.before?.stops) &&
    Array.isArray(d.periods?.after?.shifts) &&
    Array.isArray(d.periods?.after?.stops)
  );
}

export function readDrafts(owner: string, workspace: string): ShiftDraft[] {
  try {
    const raw: unknown = JSON.parse(
      localStorage.getItem(key(owner, workspace)) ?? "[]",
    );
    return Array.isArray(raw) ? raw.filter(isDraft) : [];
  } catch {
    return [];
  }
}

function write(owner: string, workspace: string, drafts: ShiftDraft[]) {
  localStorage.setItem(key(owner, workspace), JSON.stringify(drafts));
}

/** Saves the form as a draft; an id that exists is replaced, not doubled. */
export function saveDraft(
  owner: string,
  workspace: string,
  periods: ManualPeriods,
  id: string = crypto.randomUUID(),
) {
  if (isUntouched(periods.before) && isUntouched(periods.after))
    throw Error("Няма какво да се запази. Попълнете поне едно поле.");
  const draft = { id, saved: new Date().toISOString(), periods };
  write(owner, workspace, [
    draft,
    ...readDrafts(owner, workspace).filter((d) => d.id !== id),
  ]);
  return draft;
}

export function removeDraft(owner: string, workspace: string, id: string) {
  write(
    owner,
    workspace,
    readDrafts(owner, workspace).filter((d) => d.id !== id),
  );
}

/** The one draft that follows the form by itself, apart from the named ones. */
export const AUTO_DRAFT = "auto";

/**
 * Keeps what is being typed, so leaving the page loses nothing. Returns
 * whether it is kept: a browser without free storage may refuse.
 * shortcut: rewrites all drafts on every key, debounce if they reach megabytes.
 */
export function keepTyped(
  owner: string,
  workspace: string,
  periods: ManualPeriods,
  id = AUTO_DRAFT,
) {
  try {
    if (!isBlankPeriod(periods.before) || !isBlankPeriod(periods.after)) {
      saveDraft(owner, workspace, periods, id);
      return true;
    }
    if (readDrafts(owner, workspace).some((d) => d.id === AUTO_DRAFT))
      removeDraft(owner, workspace, AUTO_DRAFT);
  } catch {
    /* The form itself still works; only the copy is missing. */
  }
  return false;
}

/** A short label: the shifts in the draft, by date and name. */
export function draftLabel(draft: ShiftDraft) {
  const shifts = (["before", "after"] as const)
    .filter((p) => !isUntouched(draft.periods[p]))
    .flatMap((p) => draft.periods[p].shifts);
  const parts = shifts.map(
    (s) =>
      `${s.date.split("-").reverse().join(".")}${nameOf(s) ? ` ${nameOf(s)}` : ""}`,
  );
  return parts.length <= 2
    ? parts.join(", ")
    : `${parts.slice(0, 2).join(", ")} и още ${parts.length - 2}`;
}
