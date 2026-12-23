import { deviceStore } from "../lib/consent";
import { alphabetical } from "../lib/choice-order";
import { useContext, useState, type ReactNode } from "react";
import { LocaleContext, type Language } from "./context";
export { LocaleContext } from "./context";
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() =>
    deviceStore.getItem("factorymind.language") === "en" ? "en" : "bg",
  );
  function setLanguage(value: Language) {
    deviceStore.setItem("factorymind.language", value);
    document.documentElement.lang = value;
    setLanguageState(value);
  }
  document.documentElement.lang = language;
  return (
    <LocaleContext.Provider value={{ language, setLanguage }}>
      {children}
    </LocaleContext.Provider>
  );
}
export function LanguageSelect() {
  const { language, setLanguage } = useContext(LocaleContext);
  return (
    <select
      aria-label="Език на интерфейса"
      value={language}
      onChange={(e) => setLanguage(e.target.value as Language)}
    >
      {alphabetical(
        [
          ["bg", "Български"],
          ["en", "English"],
        ],
        (o) => o[1],
      ).map(([id, label]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </select>
  );
}
