import { createContext } from "react";
export type Language = "bg" | "en";
export const LocaleContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
}>({ language: "bg", setLanguage: () => {} });
