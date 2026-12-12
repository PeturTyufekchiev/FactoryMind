import { createElement, useContext, type ElementType } from "react";
import { jsx as single, jsxs as many, Fragment } from "react/jsx-runtime";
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
  original,
}: {
  tag: ElementType;
  properties: Record<string, unknown>;
  original: typeof single;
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
function build(
  original: typeof single,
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
    return createElement(Localized, { tag, properties: props, original, key });
  return original(tag, props, key);
}
export const jsx = (
  tag: ElementType,
  props: Record<string, unknown>,
  key?: string,
) => build(single, tag, props, key);
/** Children written out in the source: React must not ask them for keys. */
export const jsxs = (
  tag: ElementType,
  props: Record<string, unknown>,
  key?: string,
) => build(many, tag, props, key);

