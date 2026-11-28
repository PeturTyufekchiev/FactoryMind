import { uiText, uiLocale } from "../i18n/translate";
/** Only unordered choices: never apply to process order, priority, time or status progression. */
export function alphabetical<T>(
  values: readonly T[],
  label: (item: T) => string,
): T[] {
  return [...values].sort((a, b) =>
    uiText(label(a)).localeCompare(uiText(label(b)), uiLocale(), {
      numeric: true,
      sensitivity: "base",
    }),
  );
}
