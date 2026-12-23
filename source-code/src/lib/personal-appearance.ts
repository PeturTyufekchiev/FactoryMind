import { deviceStore } from "./consent";
import { cacheBootAppearance } from "./boot-appearance";
import {
  readAppearance,
  appearanceKey,
  reapplyDesign,
} from "../domain/appearance";
import { useEffect, useState } from "react";
export function usePersonalTheme(
  userId?: string,
  workspace?: string,
  enabled = true,
) {
  const owner = `${userId ?? "reference"}:${workspace ?? ""}`;
  const key = appearanceKey("theme", userId, workspace);
  const read = () =>
    readAppearance("theme", userId, workspace) === "light" ? "light" : "dark";
  const [saved, setSaved] = useState(() => ({ owner, value: read() }));
  const theme = saved.owner === owner ? saved.value : read();
  useEffect(() => {
    if (!enabled) return;
    document.documentElement.dataset.theme = theme;
    deviceStore.setItem(key, theme);
    // Ready palettes come in a light and a dark version: switch to the matching one.
    reapplyDesign();
    cacheBootAppearance();
  }, [owner, theme, enabled]);
  return [
    theme,
    (value: string) =>
      setSaved({ owner, value: value === "light" ? "light" : "dark" }),
  ] as const;
}
/** "light" or "dark" while the custom palette (fixed colours) is on, otherwise null. */
export function usePaletteMode() {
  // Only the custom palette keeps its own colours whatever the theme.
  const read = (): "light" | "dark" | null => {
    if (document.documentElement.dataset.design !== "custom") return null;
    const scheme = document.documentElement.style.colorScheme;
    return scheme === "light" || scheme === "dark" ? scheme : null;
  };
  const [mode, setMode] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setMode(read()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "data-design"],
    });
    return () => observer.disconnect();
  }, []);
  return mode;
}
