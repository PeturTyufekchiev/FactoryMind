import { uiLocale, uiText } from "../i18n/translate";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** What is wrong with a field, in the words of the app. Empty: the browser's own words stay. */
function problem(el: Control) {
  const { validity: is } = el,
    { type, min, max, step, minLength, title } = el as HTMLInputElement;
  const limit = (value: string) =>
    type === "date"
      ? new Date(`${value}T00:00:00`).toLocaleDateString(uiLocale())
      : value;
  if (is.valueMissing)
    return type === "checkbox"
      ? "Отбележете полето, за да продължите."
      : el instanceof HTMLSelectElement
        ? "Изберете от списъка."
        : "Попълнете това поле.";
  if (is.badInput)
    return type === "number" ? "Въведете число." : "Въведете цялата дата.";
  if (is.typeMismatch)
    return type === "email"
      ? "Въведете цял имейл, например ime@firma.bg."
      : "Въведете цял адрес, например https://firma.bg.";
  if (is.patternMismatch) return title;
  if (is.tooShort) return `Поне ${minLength} знака.`;
  if (is.rangeUnderflow) return `Най-малко ${limit(min)}.`;
  if (is.rangeOverflow) return `Най-много ${limit(max)}.`;
  if (is.stepMismatch && type === "number" && (!step || step === "1"))
    return "Въведете цяло число.";
  return "";
}

/** The browser's bubble speaks the browser's language: here it gets the app's. */
export function speakFieldMessages() {
  const told = new Set<Control>();
  // A told field counts as wrong until it is cleared, whoever fills it in: the next key or press checks anew.
  const clear = () => {
    for (const el of told) el.setCustomValidity("");
    told.clear();
  };
  document.addEventListener(
    "invalid",
    (e) => {
      const el = e.target as Control;
      el.setCustomValidity("");
      const words = problem(el);
      if (!words) return;
      el.setCustomValidity(uiText(words));
      told.add(el);
    },
    true,
  );
  for (const type of ["input", "change", "click", "keydown"])
    document.addEventListener(type, clear, true);
}
