import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Check, LayoutGrid, Search, X } from "lucide-react";
import {
  machineVisualGroups,
  machineVisualOptions,
  visualGroupLabels,
  visualIndustries,
} from "../domain/layout";
import type { MachineVisual } from "../domain/simulation";
import { uiText } from "../i18n/translate";
import { alphabetical } from "../lib/choice-order";
import { prefersReducedMotion } from "../lib/motion";
import { LiveModel, MachinePicture } from "./MachineModel";

const running = "#43d7b0";

function labelOf(visual: MachineVisual) {
  return (
    machineVisualOptions.find(([id]) => id === visual)?.[1] ?? "Универсална машина"
  );
}

/** A machine drawing framed for a card or a button. */
export function MachineThumb({
  visual,
  size = 120,
}: {
  visual: MachineVisual;
  size?: number;
}) {
  return (
    <svg
      className="catalog-thumb"
      viewBox="-62 -98 124 148"
      width={size}
      height={(size * 148) / 124}
      aria-hidden="true"
    >
      <ellipse className="catalog-floor" cx="1" cy="16" rx="56" ry="28" />
      <g className="catalog-machine">
        <MachinePicture visual={visual} color={running} running={false} />
      </g>
    </svg>
  );
}

/** Opens the catalog; shows the current picture and its name. */
export function MachinePicker({
  value,
  onChange,
  machineName,
  label,
  disabled,
}: {
  value: MachineVisual;
  onChange: (visual: MachineVisual) => void;
  machineName: string;
  label: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="machine-picker"
        aria-label={label}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <MachineThumb visual={value} size={38} />
        <span>
          <strong>{labelOf(value)}</strong>
          <small>
            <LayoutGrid size={11} /> Каталог
          </small>
        </span>
      </button>
      {open && (
        <MachineCatalog
          value={value}
          machineName={machineName}
          onClose={() => setOpen(false)}
          onChoose={(visual) => {
            onChange(visual);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

export function MachineCatalog({
  value,
  machineName,
  onChoose,
  onClose,
}: {
  value: MachineVisual;
  machineName: string;
  onChoose: (visual: MachineVisual) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(""),
    [industry, setIndustry] = useState("all"),
    [group, setGroup] = useState("all"),
    [picked, setPicked] = useState<MachineVisual | null>(null),
    [live, setLive] = useState<MachineVisual | null>(null);
  const root = useRef<HTMLDialogElement>(null),
    search = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const dialog = root.current,
      opener = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    search.current?.focus();
    return () => {
      dialog?.close();
      opener?.focus();
    };
  }, []);
  useEffect(() => {
    if (!picked) return;
    const timer = window.setTimeout(() => onChoose(picked), 260);
    return () => window.clearTimeout(timer);
  }, [picked]);
  const items = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const set = visualIndustries.find(([id]) => id === industry)?.[2];
    const list = machineVisualOptions.filter(
      ([id, label]) =>
        (!set || set.includes(id)) &&
        (group === "all" || (machineVisualGroups[id] ?? "processing") === group) &&
        (!needle ||
          uiText(label).toLocaleLowerCase().includes(needle) ||
          label.toLocaleLowerCase().includes(needle)),
    );
    // An industry set keeps its process order; otherwise sort by name.
    return set
      ? [...list].sort((a, b) => set.indexOf(a[0]) - set.indexOf(b[0]))
      : alphabetical(list, (item) => item[1]);
  }, [query, industry, group]);
  return (
    <dialog
      ref={root}
      className="machine-catalog"
      aria-labelledby="catalog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === root.current) onClose();
      }}
    >
      <header className="catalog-head">
        <div>
          <span className="eyebrow">КАТАЛОГ НА МАШИНИТЕ</span>
          <h2 id="catalog-title">Изберете изображение</h2>
          <p className="muted">За: {machineName}</p>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Затвори каталога"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      <div className="catalog-tools">
        <label className="catalog-search">
          <Search size={15} />
          <input
            ref={search}
            type="search"
            aria-label="Търсене в каталога"
            placeholder="Търсене: пещ, лента, робот…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="catalog-chips" role="group" aria-label="Индустрия">
          {[["all", "Всички индустрии"] as const, ...visualIndustries].map(
            ([id, label]) => (
              <button
                type="button"
                key={id}
                className="catalog-chip"
                aria-pressed={industry === id}
                onClick={() => setIndustry(id)}
              >
                {label}
              </button>
            ),
          )}
        </div>
        <div className="catalog-tabs" role="group" aria-label="Категория">
          {visualGroupLabels.map(([id, label]) => (
            <button
              type="button"
              key={id}
              className="catalog-tab"
              aria-pressed={group === id}
              onClick={() => setGroup(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="catalog-grid" key={`${industry}-${group}`}>
        {items.map(([id, label], i) => {
          const visual = id as MachineVisual;
          const current = (picked ?? value) === visual;
          return (
            <button
              type="button"
              key={id}
              className={`catalog-card ${current ? "current" : ""} ${picked === visual ? "picked" : ""}`}
              style={{ "--i": Math.min(i, 16) } as CSSProperties}
              aria-pressed={current}
              onClick={() => setPicked(visual)}
              onPointerEnter={() => setLive(visual)}
              onPointerLeave={() => setLive(null)}
              onFocus={() => setLive(visual)}
              onBlur={() => setLive(null)}
            >
              <span className="catalog-stage">
                <MachineThumb visual={visual} />
                {live === visual && !prefersReducedMotion() && (
                  <LiveModel visual={visual} />
                )}
              </span>
              <strong>{label}</strong>
              <small>
                {
                  visualGroupLabels.find(
                    ([g]) => g === (machineVisualGroups[id] ?? "processing"),
                  )?.[1]
                }
              </small>
              {current && (
                <span className="catalog-check" aria-hidden="true">
                  <Check size={13} />
                </span>
              )}
            </button>
          );
        })}
        {!items.length && (
          <p className="catalog-empty muted">
            Няма изображение по тези критерии. Изчистете търсенето или изберете
            „Всички“.
          </p>
        )}
      </div>
      <footer className="catalog-foot muted">
        {items.length} {items.length === 1 ? "изображение" : "изображения"} ·
        схематични символи, не реални модели на
        производители
      </footer>
    </dialog>
  );
}
