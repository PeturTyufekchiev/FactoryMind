import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { unlock } from "../lib/achievements";
import { uiText } from "../i18n/translate";

export interface Command {
  id: string;
  label: string;
  group: string;
  hint?: string;
  icon: ComponentType<{ size?: number }>;
  run: () => void;
}

/** Case-insensitive search across the label, group and hint of each command, in Bulgarian and as shown. */
export function filterCommands(commands: readonly Command[], query: string) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...commands];
  return commands.filter((command) => {
    const shown = [command.label, command.group, command.hint ?? ""];
    const text = [...shown, ...shown.map((part) => uiText(part))]
      .join(" ")
      .toLocaleLowerCase();
    return words.every((word) => text.includes(word));
  });
}

const isMac =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const shortcutLabel = isMac ? "⌘K" : "Ctrl K";

/** Opens with Ctrl+K (⌘K on a Mac) or the search button in the top bar. */
export function CommandPalette({
  commands,
  open,
  onOpenChange,
}: {
  commands: Command[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = useMemo(
    () => filterCommands(commands, query),
    [commands, query],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      setQuery("");
      setActive(0);
      element.showModal();
      unlock("quick-search");
      input.current?.focus();
    } else if (!open && element.open) element.close();
  }, [open]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function choose(command: Command | undefined) {
    if (!command) return;
    onOpenChange(false);
    command.run();
  }

  let lastGroup = "";
  return (
    <dialog
      ref={dialog}
      className="command-palette"
      aria-label="Бързо търсене"
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      onClick={(event) => {
        if (event.target === dialog.current) onOpenChange(false);
      }}
    >
      <label className="command-search">
        <Search size={17} aria-hidden="true" />
        <input
          ref={input}
          value={query}
          placeholder="Търсете страница, машина или настройка…"
          aria-label="Търсене"
          aria-controls="command-results"
          aria-activedescendant={
            results[active] ? `command-${results[active].id}` : undefined
          }
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((i) => Math.min(results.length - 1, i + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              choose(results[active]);
            }
          }}
        />
        <kbd>Esc</kbd>
      </label>
      <ul id="command-results" role="listbox" ref={list}>
        {results.map((command, index) => {
          const heading = command.group !== lastGroup;
          lastGroup = command.group;
          const Icon = command.icon;
          return (
            <li key={command.id} role="presentation">
              {heading && <span className="command-group">{command.group}</span>}
              <button
                type="button"
                id={`command-${command.id}`}
                role="option"
                aria-selected={index === active}
                data-index={index}
                className={index === active ? "active" : ""}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(command)}
              >
                <Icon size={16} />
                <span>{command.label}</span>
                {command.hint && <small>{command.hint}</small>}
                {index === active && (
                  <CornerDownLeft size={14} className="command-enter" />
                )}
              </button>
            </li>
          );
        })}
        {!results.length && (
          <li className="command-empty">Нищо не съвпада с „{query}“.</li>
        )}
      </ul>
    </dialog>
  );
}
