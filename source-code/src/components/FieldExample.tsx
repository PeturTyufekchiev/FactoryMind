import { useContext } from "react";
import { LocaleContext } from "../i18n/context";
import { uiText } from "../i18n/translate";
import type { FieldExample as Example } from "../domain/field-examples";
export function FieldExample({
  example,
  id,
}: {
  example: Example;
  id?: string;
}) {
  useContext(LocaleContext);
  return (
    <small id={id} className="field-example">
      <span>Пример:</span> {uiText(example.sample)}
      {example.hint && <> · {uiText(example.hint)}</>}
    </small>
  );
}
