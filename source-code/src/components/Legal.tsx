import { useContext, type ReactNode } from "react";
import { LocaleContext } from "../i18n/locale";

/** The legal pages are plain files in public/, so they open before sign-in too. */
export function LegalLink({
  page,
  children,
}: {
  page: "terms" | "privacy";
  children: ReactNode;
}) {
  const { language } = useContext(LocaleContext);
  return (
    <a
      href={`/${page}.html${language === "en" ? "#en" : ""}`}
      target="_blank"
      rel="noopener"
    >
      {children}
    </a>
  );
}
