import { deviceStore } from "../lib/consent";
import { alphabetical } from "../lib/choice-order";
import { useContext } from "react";
import { LocaleContext } from "../i18n/context";
import { revealFrom } from "../lib/motion";
import { useEffect, useState } from "react";
import { Panel, Field, Note } from "./ui";
import { Collapsible } from "./ManualEntry";
import { SoundToggle } from "./SoundToggle";
import { LiteMotionToggle } from "./LiteMotionToggle";
import {
  readAppearance,
  appearanceKey,
  applyDesign,
  defaultDesign,
  normalizeDesign,
  paletteFor,
  palettes,
  paletteError,
  readCustomPalette,
  type Palette,
} from "../domain/appearance";
const options = [
  ["command", "Команден център", "Ментов акцент и графитен интерфейс"],
  ["studio", "Студио", "Виолетов интерфейс и меки форми"],
  ["precision", "Прецизност", "Син интерфейс и прави ъгли"],
  ["forest", "Гора", "Изумруден фон и свеж зелен акцент"],
  ["sand", "Пясък", "Пясъчни и топли кремави тонове"],
  ["ocean", "Лагуна", "Морско синьо и тюркоазен акцент"],
  ["graphite", "Графит", "Неутрално сиво и стоманен акцент"],
  ["ruby", "Рубин", "Дълбоко червено и розови нюанси"],
  ["neon", "Неон", "Ярко лаймово с висок контраст"],
  ["lavender", "Лавандула", "Нежно лилаво и меки тонове"],
  ["onyx", "Оникс", "Графитено черно и кремаво"],
  ["coral", "Корал", "Светло сиво и коралово червено"],
  ["petrol", "Петрол", "Петролно синьо и лаймов акцент"],
  ["ironwork", "Ковано желязо", "Пергамент и ръждиво червено"],
  ["stone", "Камък", "Почти бяло и свеж лайм"],
  ["custom", "Собствена тема", "Ваш собствен фон, меню, карти и цветове"],
];
export function Appearance({
  owner,
  workspace,
  theme,
}: {
  owner?: string;
  workspace?: string;
  theme: string;
}) {
  useContext(LocaleContext);
  const storageKey = appearanceKey("design", owner, workspace);
  const [style, setStyle] = useState(
    () =>
      normalizeDesign(readAppearance("design", owner, workspace) ?? defaultDesign),
  );
  const [draft, setDraft] = useState(() => readCustomPalette(owner, workspace));
  const [message, setMessage] = useState("");
  useEffect(() => {
    applyDesign(style, owner, workspace);
  }, [style, owner, workspace]);
  /** Saved only on a click, so that just opening the page is not taken for a choice. */
  function choose(id: string) {
    setStyle(id);
    deviceStore.setItem(storageKey, id);
    setMessage("");
  }
  const error = paletteError(draft);
  function save() {
    if (error) return;
    deviceStore.setItem(
      appearanceKey("palette", owner, workspace),
      JSON.stringify(draft),
    );
    setStyle("custom");
    deviceStore.setItem(storageKey, "custom");
    applyDesign("custom", owner, workspace);
    setMessage("Личната тема е приложена.");
  }
  return (
    <Panel title="Дизайн на приложението">
      <SoundToggle />
      <LiteMotionToggle />
      <Collapsible
        title={`Цветова тема: ${options.find((item) => item[0] === style)?.[1] ?? ""}`}
        count={options.length}
        hint="Личен избор за този профил и тази фабрика в този браузър. Не променя темата на колегите."
      >
      <div className="appearance-options">
        {[
          ...alphabetical(
            options.filter((item) => item[0] !== "custom"),
            (item) => item[1],
          ),
          options.find((item) => item[0] === "custom")!,
        ].map(([id, title, description]) => (
          <button
            className={`appearance-choice ${id === style ? "selected" : ""}`}
            aria-pressed={id === style}
            key={id}
            onClick={(e) =>
              revealFrom(e, () => choose(id))
            }
          >
            <i
              data-style={id}
              style={
                palettes[id]
                  ? {
                      // The swatch shows the version that matches the current theme.
                      background: `linear-gradient(130deg,${paletteFor(id, theme)!.background} 50%,${paletteFor(id, theme)!.accent} 50%)`,
                    }
                  : id === "custom"
                    ? {
                        background: `linear-gradient(130deg,${draft.background} 50%,${draft.accent} 50%)`,
                      }
                    : undefined
              }
            />
            <strong>{title}</strong>
            <small>{description}</small>
          </button>
        ))}
      </div>
      {style === "custom" && (
        <div className="personal-palette">
          <h3>Създайте лична тема</h3>
          <div className="palette-editor">
            {(
              [
                ["background", "Фон на страницата"],
                ["surface", "Цвят на картите"],
                ["sidebar", "Фон на менюто"],
                ["text", "Цвят на текста"],
                ["accent", "Акцент и бутони"],
              ] as [keyof Palette, string][]
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  type="color"
                  value={draft[key]}
                  onChange={(e) => {
                    setDraft({ ...draft, [key]: e.target.value });
                    setMessage("");
                  }}
                />
              </Field>
            ))}
          </div>
          <div
            className="palette-preview"
            style={{
              background: draft.background,
              color: draft.text,
              borderColor: draft.accent,
            }}
          >
            <span style={{ background: draft.sidebar }}>FactoryMind</span>
            <div style={{ background: draft.surface }}>
              <strong>Преглед на вашата тема</strong>
              <p>Производство · анализ · симулация</p>
              <b style={{ color: draft.accent }}>1 280</b>
            </div>
          </div>
          {error && <Note tone="warning">{error}</Note>}
          <div className="button-group">
            <button
              className="button primary"
              onClick={save}
              disabled={!!error}
            >
              Приложи моята тема
            </button>
            <button
              className="button subtle"
              onClick={() => {
                setDraft({ ...palettes.forest });
                setMessage("");
              }}
            >
              Възстанови цветовете
            </button>
          </div>
          {message && <p role="status">{message}</p>}
        </div>
      )}
      </Collapsible>
    </Panel>
  );
}
export function restoreAppearance(owner?: string, workspace?: string) {
  applyDesign(
    readAppearance("design", owner, workspace) ?? defaultDesign,
    owner,
    workspace,
  );
}
