import { cacheBootAppearance } from "./boot-appearance";
import { readAppearance, appearanceKey } from "../domain/appearance";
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
    localStorage.setItem(key, theme);
    cacheBootAppearance();
  }, [owner, theme, enabled]);
  return [
    theme,
    (value: string) =>
      setSaved({ owner, value: value === "light" ? "light" : "dark" }),
  ] as const;
}
