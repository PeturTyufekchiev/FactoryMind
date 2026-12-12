import type { ElementType } from "react";
import { jsx, jsxs } from "./jsx-runtime";

export { Fragment, type JSX } from "./jsx-runtime";

export function jsxDEV(
  tag: ElementType,
  props: Record<string, unknown>,
  key?: string,
  isStaticChildren?: boolean,
) {
  return (isStaticChildren ? jsxs : jsx)(tag, props, key);
}
