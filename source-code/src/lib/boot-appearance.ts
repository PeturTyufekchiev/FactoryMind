import { deviceStore } from "./consent";
/** Cache colors only: no user content, session tokens or permissions. */
export const bootAppearanceKey = "factorymind.boot-palette.v1";
export const bootColorProperties = [
  "--bg",
  "--surface",
  "--surface2",
  "--surface3",
  "--sidebar",
  "--border",
  "--text",
  "--muted",
  "--faint",
  "--cyan",
  "--theme-wash",
  "--theme-button",
  "--green",
  "--amber",
] as const;
export function cacheBootAppearance() {
  try {
    const root = document.documentElement,
      style = getComputedStyle(root);
    const colors = Object.fromEntries(
      bootColorProperties
        .map((key) => [key, style.getPropertyValue(key).trim()])
        .filter(([, value]) =>
          /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value),
        ),
    );
    if (!colors["--bg"] || !colors["--text"]) return;
    deviceStore.setItem(
      bootAppearanceKey,
      JSON.stringify({
        version: 1,
        theme: root.dataset.theme === "light" ? "light" : "dark",
        design: root.dataset.design ?? "command",
        scheme: style.colorScheme === "light" ? "light" : "dark",
        colors,
      }),
    );
  } catch {
    /* A denied browser preference store must not prevent login. */
  }
}
