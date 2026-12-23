/**
 * The cookie choice. Sign-in and the person's work are always kept on the device;
 * optional values are kept only with consent. Until then, or after a refusal, they
 * live in memory, so every setting still works for the visit.
 */
export const CONSENT_KEY = "factorymind.consent.v1";
const optional = {
  prefs:
    /^factorymind\.(?:(?:theme|design|palette|boot-palette|click-sound|lite-motion)\.|(?:language|simulator\.view|liveComparison\.open)$)/,
  badges: /^factorymind\.(?:achievements|visited)\./,
};
export type Consent = Record<keyof typeof optional, boolean>;
const groups = Object.keys(optional) as (keyof Consent)[];
const visit = new Map<string, string>();

/** The saved answer, or null while the person has not answered. */
export function readConsent(): Consent | null {
  try {
    const saved = JSON.parse(deviceStore.getItem(CONSENT_KEY) ?? "null");
    return groups.every((group) => typeof saved?.[group] === "boolean")
      ? saved
      : null;
  } catch {
    return null;
  }
}

function allowed(key: string) {
  const group = groups.find((name) => optional[name].test(key));
  return !group || readConsent()?.[group] === true;
}

/** Use in place of localStorage for every key listed in `optional`. */
export const deviceStore = {
  getItem: (key: string) => visit.get(key) ?? localStorage.getItem(key),
  setItem(key: string, value: string) {
    visit.set(key, value);
    if (!allowed(key)) return;
    localStorage.setItem(key, value);
    visit.delete(key);
  },
  removeItem(key: string) {
    visit.delete(key);
    localStorage.removeItem(key);
  },
};

export function saveConsent(choice: Consent) {
  try {
    deviceStore.setItem(CONSENT_KEY, JSON.stringify(choice));
    for (const group of groups) {
      const keys = (choice[group] ? [...visit.keys()] : Object.keys(localStorage))
        .filter((key) => optional[group].test(key));
      for (const key of keys) {
        const value = deviceStore.getItem(key)!;
        if (!choice[group]) localStorage.removeItem(key);
        deviceStore.setItem(key, value);
      }
    }
  } catch {
    /* The browser blocks saving: the answer holds for this visit. */
  }
}
