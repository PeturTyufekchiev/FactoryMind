import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Cookie, X } from "lucide-react";
import { readConsent, saveConsent, type Consent } from "../lib/consent";
import { LegalLink } from "./Legal";
import { LEGAL_PAGES } from "../domain/terms";
import { Panel } from "./ui";

const OPEN_EVENT = "factorymind:cookies";
const openCookies = () => window.dispatchEvent(new Event(OPEN_EVENT));
const refused: Consent = { prefs: false, badges: false };

/** The cookie rolls in along the belt; accepting takes a bite out of it. */
function CookieArt() {
  const bite = useId();
  return (
    <svg className="cookie-art" viewBox="0 0 44 44" aria-hidden="true">
      <mask id={bite}>
        <rect width="44" height="44" fill="#fff" />
        <g className="cookie-bite">
          <circle cx="37" cy="6" r="7" />
          <circle cx="43" cy="15" r="6" />
          <circle cx="28" cy="1" r="5" />
        </g>
      </mask>
      <g mask={`url(#${bite})`}>
        <circle cx="22" cy="22" r="22" fill="#b97a3d" />
        <circle cx="22" cy="21" r="20" fill="#dba463" />
        <g fill="#5a3520">
          <circle cx="14" cy="13" r="3.2" />
          <circle cx="26" cy="17" r="2.6" />
          <circle cx="11" cy="25" r="2.4" />
          <circle cx="21" cy="28" r="3.4" />
          <circle cx="32" cy="27" r="2.9" />
          <circle cx="25" cy="36" r="2.1" />
        </g>
      </g>
    </svg>
  );
}

function Choice({
  title,
  text,
  checked,
  onChange,
}: {
  title: string;
  text: string;
  checked: boolean;
  /** Left out for the group that is always on. */
  onChange?: (checked: boolean) => void;
}) {
  return (
    <label className="cookie-choice">
      <span>
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={!onChange}
        onChange={(e) => onChange?.(e.target.checked)}
      />
    </label>
  );
}

/** Asks once, without blocking the page; later it opens from Settings or the corner button. */
export function Cookies() {
  const [phase, setPhase] = useState<"open" | "closing" | "saved" | "closed">(
    () => (readConsent() ? "closed" : "open"),
  );
  const leaving = phase === "closing" || phase === "saved";
  const [details, setDetails] = useState(false);
  const [draft, setDraft] = useState(() => readConsent() ?? refused);
  const [bitten, setBitten] = useState(false);
  /** Opened on request, so it can be closed without an answer. */
  const [reopened, setReopened] = useState(false);
  const card = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);
  const id = useId();

  useEffect(() => {
    const open = () => {
      const saved = readConsent() ?? refused;
      opener.current = document.activeElement;
      setDraft(saved);
      setBitten(saved.prefs || saved.badges);
      setDetails(true);
      setReopened(true);
      setPhase("open");
    };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  useEffect(() => {
    if (phase === "open" && opener.current) card.current?.focus();
    if (!leaving) return;
    let current = true;
    // With reduced motion there is no animation to wait for, so the card goes at once.
    void Promise.allSettled(
      card.current?.getAnimations().map((animation) => animation.finished) ?? [],
    ).then(() => {
      if (!current) return;
      setPhase("closed");
      setDetails(false);
    });
    return () => {
      current = false;
    };
  }, [phase]);

  // The opener is back on screen only once the card has gone.
  useEffect(() => {
    if (phase !== "closed" || !opener.current) return;
    const back = opener.current.isConnected
      ? opener.current
      : document.querySelector(".cookies-launcher");
    if (back instanceof HTMLElement) back.focus();
    opener.current = null;
  }, [phase]);

  const answer = (choice: Consent) => {
    saveConsent(choice);
    setDraft(choice);
    setBitten(choice.prefs || choice.badges);
    setPhase("saved");
  };

  if (phase === "closed")
    return (
      <button
        type="button"
        className="cookies-launcher"
        aria-label="Бисквитки"
        title="Бисквитки"
        onClick={openCookies}
      >
        <Cookie size={19} aria-hidden="true" />
      </button>
    );
  return (
    <section
      ref={card}
      className={`cookies ${leaving ? `closing ${phase}` : ""} ${bitten ? "bitten" : ""}`}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      tabIndex={-1}
      inert={leaving}
      onKeyDown={(e) => {
        if (e.key === "Escape" && reopened) setPhase("closing");
      }}
    >
      <header>
        <CookieArt />
        <h2 id={`${id}-title`}>Бисквитки</h2>
        {reopened && (
          <button
            type="button"
            className="icon-button"
            aria-label="Затвори"
            onClick={() => setPhase("closing")}
          >
            <X size={18} />
          </button>
        )}
      </header>
      <p id={`${id}-text`}>
        Пазим на това устройство входа и работата ви. Ако сте съгласни, ще
        помним и темата, езика и звуците. Без реклами и проследяване.{" "}
        {LEGAL_PAGES && (
          <LegalLink page="privacy">Политика за поверителност</LegalLink>
        )}
      </p>
      <button
        type="button"
        className="cookies-more"
        aria-expanded={details}
        aria-controls={`${id}-details`}
        onClick={() => setDetails(!details)}
      >
        Избери какво да пазим
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      <div
        id={`${id}-details`}
        className={`cookies-details ${details ? "open" : ""}`}
        inert={!details}
      >
        <div>
          <Choice
            title="Необходими"
            text="Входът, черновите и работата ви. Без тях приложението не работи."
            checked
          />
          <Choice
            title="Предпочитания"
            text="Тема, цветове, език, звуци и изглед на симулатора."
            checked={draft.prefs}
            onChange={(prefs) => setDraft({ ...draft, prefs })}
          />
          <Choice
            title="Значки"
            text="Кои раздели сте отворили и копие на значките ви. Спечелените остават в профила ви."
            checked={draft.badges}
            onChange={(badges) => setDraft({ ...draft, badges })}
          />
          <p>Ако изключите група, записите ѝ се изтриват от това устройство.</p>
          <button
            type="button"
            className="button subtle"
            onClick={() => answer(draft)}
          >
            Запази избора
          </button>
        </div>
      </div>
      <div className="cookies-actions">
        <button
          type="button"
          className="button subtle"
          onClick={() => answer(refused)}
        >
          Откажи
        </button>
        <button
          type="button"
          className="button primary"
          onClick={() => answer({ prefs: true, badges: true })}
        >
          Приеми
        </button>
      </div>
    </section>
  );
}

export function CookieSettings() {
  return (
    <Panel title="Бисквитки">
      <p className="muted">
        Какво помни FactoryMind на това устройство. Можете да промените избора
        си по всяко време.
      </p>
      <button type="button" className="button subtle" onClick={openCookies}>
        <Cookie size={16} aria-hidden="true" /> Промени избора
      </button>
    </Panel>
  );
}
