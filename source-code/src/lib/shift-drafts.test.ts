import { beforeEach, describe, expect, it } from "vitest";
import { emptyShift, newPeriods } from "../domain/manual-entry";
import { AUTO_DRAFT, draftLabel, keepTyped, readDrafts, removeDraft, saveDraft } from "./shift-drafts";

beforeEach(() => {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage;
});

describe("unfinished shifts", () => {
  const filled = () => {
    const p = newPeriods();
    p.before.shifts = [
      { ...emptyShift(), date: "2026-12-10", shift: "B", speed: 420 },
    ];
    return p;
  };

  it("saves, replaces by id and removes a draft for one factory only", () => {
    const d = saveDraft("u", "f1", filled());
    saveDraft("u", "f1", filled(), d.id);
    expect(readDrafts("u", "f1")).toHaveLength(1);
    expect(readDrafts("u", "f2")).toEqual([]);
    expect(draftLabel(readDrafts("u", "f1")[0])).toBe("10.12.2026 Смяна B");
    removeDraft("u", "f1", d.id);
    expect(readDrafts("u", "f1")).toEqual([]);
  });

  it("refuses an empty form and ignores broken stored data", () => {
    expect(() => saveDraft("u", "f1", newPeriods())).toThrow(/Няма какво/);
    localStorage.setItem("factorymind.shift-drafts.u.f1", "{not json");
    expect(readDrafts("u", "f1")).toEqual([]);
  });

  it("keeps what is typed by itself and forgets it once the form is blank", () => {
    const typed = filled();
    typed.before.shifts[0].total = 100;
    expect(keepTyped("u", "f1", typed)).toBe(true);
    expect(keepTyped("u", "f1", typed)).toBe(true);
    expect(readDrafts("u", "f1").map((d) => d.id)).toEqual([AUTO_DRAFT]);
    expect(keepTyped("u", "f1", newPeriods())).toBe(false);
    expect(readDrafts("u", "f1")).toEqual([]);
  });
});
