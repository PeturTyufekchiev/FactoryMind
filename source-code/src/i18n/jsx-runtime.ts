import { createElement, useContext, type ElementType } from "react";
import { jsx as original, Fragment } from "react/jsx-runtime";
import { LocaleContext } from "./context";
import { translate } from "./translate";
export { Fragment };
export type { JSX } from "react/jsx-runtime";
const fields = new Set([
  "children",
  "title",
  "label",
  "description",
  "eyebrow",
  "placeholder",
  "aria-label",
  "alt",
  "name",
]);
function Localized({
  tag,
  properties,
}: {
  tag: ElementType;
  properties: Record<string, unknown>;
}) {
  const { language } = useContext(LocaleContext);
  if (language === "bg") return original(tag, properties);
  const props = { ...properties };
  for (const [key, value] of Object.entries(props)) {
    if (!fields.has(key)) continue;
    if (typeof value === "string") props[key] = translate(value);
    else if (key === "children" && Array.isArray(value))
      props[key] = value.map((v) => (typeof v === "string" ? translate(v) : v));
  }
  return original(tag, props);
}
export function jsx(
  tag: ElementType,
  props: Record<string, unknown>,
  key?: string,
) {
  if (
    Object.entries(props ?? {}).some(
      ([k, v]) =>
        fields.has(k) &&
        ((typeof v === "string" && /[А-Яа-я]/.test(v)) ||
          (k === "children" &&
            Array.isArray(v) &&
            v.some((s) => typeof s === "string" && /[А-Яа-я]/.test(s)))),
    )
  )
    return createElement(Localized, { tag, properties: props, key });
  return original(tag, props, key);
}
export const jsxs = jsx;
