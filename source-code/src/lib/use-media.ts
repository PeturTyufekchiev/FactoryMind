import { useSyncExternalStore } from "react";
/** Whether the screen matches the query now, kept current when it is turned or resized. */
export const useMedia = (query: string) =>
  useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
  );
