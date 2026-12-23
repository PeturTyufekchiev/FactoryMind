import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_KEY, deviceStore, readConsent, saveConsent } from "./consent";

/** Like the browser's Storage: the saved keys are the object's own enumerable keys. */
function fakeStorage(saved: Record<string, string>) {
  return Object.create(
    {
      getItem(this: Record<string, string>, key: string) {
        return Object.hasOwn(this, key) ? this[key] : null;
      },
      setItem(this: Record<string, string>, key: string, value: string) {
        this[key] = value;
      },
      removeItem(this: Record<string, string>, key: string) {
        delete this[key];
      },
    },
    Object.getOwnPropertyDescriptors(saved),
  ) as Record<string, string>;
}

const LANGUAGE = "factorymind.language",
  THEME = "factorymind.theme.u.w",
  VISITED = "factorymind.visited.v1.u";
const work = {
  "sb-project-auth-token": "session",
  "factorymind.scenarios": "[1]",
  "factorymind.layouts.u": "{}",
  "factorymind.shift-drafts.u.w": "[2]",
  "factorymind.training.v1.u:w": "{}",
  "factorymind.onboarding.v1.u": "started",
};
let device: Record<string, string>;
const start = (saved: Record<string, string> = {}) => {
  device = fakeStorage(saved);
  vi.stubGlobal("localStorage", device);
};

describe("what may be kept on the device", () => {
  beforeEach(() => {
    start();
    for (const key of [CONSENT_KEY, LANGUAGE, THEME, VISITED])
      deviceStore.removeItem(key);
  });

  it("before the answer keeps new settings for the visit only and deletes nothing", () => {
    start({ [THEME]: "light", ...work });
    deviceStore.setItem(LANGUAGE, "en");
    deviceStore.setItem("factorymind.scenarios", "[1,2]");
    expect(readConsent()).toBeNull();
    expect(deviceStore.getItem(LANGUAGE)).toBe("en");
    expect(device).not.toHaveProperty([LANGUAGE]);
    expect(deviceStore.getItem(THEME)).toBe("light");
    expect(device).toMatchObject({
      ...work,
      [THEME]: "light",
      "factorymind.scenarios": "[1,2]",
    });
  });

  it("saves what was changed before the answer once it is accepted", () => {
    deviceStore.setItem(LANGUAGE, "en");
    saveConsent({ prefs: true, badges: true });
    expect(device[LANGUAGE]).toBe("en");
    deviceStore.setItem(THEME, "light");
    expect(device[THEME]).toBe("light");
  });

  it("removes only the refused settings, keeps them for the visit and never touches the work", () => {
    start({ [THEME]: "light", [VISITED]: "[]", ...work });
    saveConsent({ prefs: false, badges: false });
    expect(Object.keys(device).sort()).toEqual(
      [CONSENT_KEY, ...Object.keys(work)].sort(),
    );
    expect(device).toMatchObject(work);
    expect(deviceStore.getItem(THEME)).toBe("light");
    deviceStore.setItem(THEME, "dark");
    expect(deviceStore.getItem(THEME)).toBe("dark");
    expect(device).not.toHaveProperty([THEME]);
  });

  it("treats each group on its own", () => {
    saveConsent({ prefs: true, badges: false });
    deviceStore.setItem(LANGUAGE, "en");
    deviceStore.setItem(VISITED, "[]");
    expect(device[LANGUAGE]).toBe("en");
    expect(device).not.toHaveProperty([VISITED]);
  });

  it("asks again when the saved answer is damaged", () => {
    for (const bad of ["{", "null", '{"prefs":"yes","badges":true}']) {
      start({ [CONSENT_KEY]: bad });
      expect(readConsent()).toBeNull();
    }
  });

  it("holds the answer for the visit when the browser blocks saving", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw Error("blocked");
      },
      removeItem: () => undefined,
    });
    saveConsent({ prefs: true, badges: false });
    expect(readConsent()).toEqual({ prefs: true, badges: false });
  });
});
