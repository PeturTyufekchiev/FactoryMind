import { useContext } from "react";
import { LocaleContext } from "../i18n/context";
import { uiText } from "../i18n/translate";
import type { FieldExample as Example } from "../domain/field-examples";

/** The example stands in the empty field; "e.g." keeps it from passing for a saved value. */
export const examplePlaceholder = (example?: Example) =>
  example && uiText(`напр. ${example.sample}`);

/** What to watch for, under the field. */
export function FieldHint({ example, id }: { example?: Example; id?: string }) {
  useContext(LocaleContext);
  if (!example?.hint) return null;
  return (
    <small id={id} className="field-example">
      {uiText(example.hint)}
    </small>
  );
}
