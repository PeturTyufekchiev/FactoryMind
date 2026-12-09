import { describe, expect, it } from "vitest";
import {
  CLICK_SOUND_KEY,
  MIN_CLICK_GAP_MS,
  isClickTooSoon,
  readClickSoundEnabled,
  writeClickSoundEnabled,
} from "./click-sound";

function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

function blockedStore() {
  return {
    getItem: () => {
      throw new Error("storage blocked");
    },
    setItem: () => {
      throw new Error("storage blocked");
    },
  };
}

describe("click sound preference", () => {
  it("is on by default and remembers when it is switched off", () => {
    const store = memoryStore();
    expect(readClickSoundEnabled(store)).toBe(true);
    writeClickSoundEnabled(false, store);
    expect(store.getItem(CLICK_SOUND_KEY)).toBe("off");
    expect(readClickSoundEnabled(store)).toBe(false);
    writeClickSoundEnabled(true, store);
    expect(readClickSoundEnabled(store)).toBe(true);
  });

  it("keeps the choice for the page when storage is blocked", () => {
    const blocked = blockedStore();
    expect(readClickSoundEnabled(blocked)).toBe(true);
    writeClickSoundEnabled(false, blocked);
    expect(readClickSoundEnabled(blocked)).toBe(false);
    writeClickSoundEnabled(true, memoryStore());
    expect(readClickSoundEnabled(blocked)).toBe(true);
  });
});

describe("click sound throttling", () => {
  it("skips clicks that follow too closely", () => {
    expect(isClickTooSoon(1000, 1000 - MIN_CLICK_GAP_MS + 1)).toBe(true);
    expect(isClickTooSoon(1000, 1000 - MIN_CLICK_GAP_MS)).toBe(false);
    expect(isClickTooSoon(0, Number.NEGATIVE_INFINITY)).toBe(false);
  });
});
