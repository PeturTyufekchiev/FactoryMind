import { uiLocale } from "../i18n/translate";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  Check,
  ClipboardPaste,
  Plus,
  Timer,
  Trash2,
} from "lucide-react";
import { percent } from "./ui";
import { Unfold } from "./Unfold";
import {
  emptyShift,
  emptyStop,
  evaluateShift,
  evaluateStop,
  stopGroups,
  shiftNames,
  parsePastedShifts,
  type ShiftName,
  nameOf,
  withoutRepeats,
  isBlankPeriod,
  isBlankShift,
  periodLabels,
  type ManualPeriods,
  type Period,
  stopTypes,
  type ManualShift,
  type ManualStop,
} from "../domain/manual-entry";

/** Reads "172 800", "172800" or "0,5" as a number; empty stays empty. */
function readNumber(text: string): number | null {
  const clean = text.replace(/[\s ]/g, "").replace(",", ".");
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : Number.NaN;
}
const show = (v: number | null) =>
  v === null || Number.isNaN(v) ? "" : String(v);

export function Field({
  label,
  hint,
  error,
  warning,
  wide,
  children,
}: {
  label: string;
  hint: string;
  error?: string;
  warning?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`entry-field ${error ? "invalid" : warning ? "warn" : ""} ${wide ? "wide" : ""}`}
    >
      <span className="entry-label">{label}</span>
      {children}
      {error ? (
        <small className="entry-error">{error}</small>
      ) : warning ? (
        <small className="entry-warning">
          <AlertTriangle size={11} /> {warning}
        </small>
      ) : (
        <small className="entry-hint">{hint}</small>
      )}
    </label>
  );
}

export function NumberInput({
  value,
  onChange,
  suffix,
  label,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  suffix: string;
  label: string;
}) {
  const [text, setText] = useState(show(value));
  return (
    <span className="entry-input">
      <input
        aria-label={label}
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(readNumber(e.target.value));
        }}
      />
      <em>{suffix}</em>
    </span>
  );
}

function ShiftCard({
  shift,
  index,
  canRemove,
  open,
  onToggle,
  onChange,
  onRemove,
  onDone,
}: {
  shift: ManualShift;
  index: number;
  canRemove: boolean;
  open: boolean;
  onToggle: () => void;
  onChange: (s: ManualShift) => void;
  onRemove: () => void;
  /** Enter was pressed in the last field. */
  onDone: () => void;
}) {
  const [more, setMore] = useState(
    shift.plannedStopMinutes !== null ||
      shift.slowMinutes !== null ||
      !!shift.name,
  );
  /** Enter goes to the next field, so a shift is typed without the mouse. */
  const onEnter = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    const fields = [
      ...e.currentTarget.querySelectorAll<HTMLElement>("input, select"),
    ];
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) next.focus();
    else onDone();
  };
  const r = evaluateShift(shift);
  const set = (patch: Partial<ManualShift>) => onChange({ ...shift, ...patch });
  const num = (
    key: keyof ManualShift,
    label: string,
    hint: string,
    suffix: string,
  ) => (
    <Field
      label={label}
      hint={hint}
      error={shift[key] === null ? undefined : r.errors[key]}
      warning={r.warnings[key]}
    >
      <NumberInput
        label={`${label} · смяна ${index + 1}`}
        value={shift[key] as number | null}
        suffix={suffix}
        onChange={(v) => set({ [key]: v })}
      />
    </Field>
  );
  const title = nameOf(shift) || `Смяна ${index + 1}`;
  const complete = !!r.values;
  return (
    <article
      className={`entry-card ${open ? "open" : "collapsed"}`}
      onKeyDown={onEnter}
    >
      <header>
        <button
          type="button"
          className="entry-toggle"
          aria-expanded={open}
          onClick={onToggle}
        >
          <span className={`entry-index ${complete ? "done" : ""}`}>
            {complete ? <Check size={13} strokeWidth={3} /> : index + 1}
          </span>
          <span className="entry-title">
            <strong>{title}</strong>
            <small>
              {shift.date.split("-").reverse().join(".")}
              {shift.shift && shift.name.trim() ? ` · смяна ${shift.shift}` : ""}
              {!open && shift.total !== null && !Number.isNaN(shift.total)
                ? ` · ${shift.total.toLocaleString(uiLocale())} бр.`
                : ""}
            </small>
          </span>
          {r.values ? (
            open ? (
              <span className="entry-kpis">
                <span>Наличност {percent(r.values.availability)}</span>
                <span>Производителност {percent(r.values.performance)}</span>
                <span>Качество {percent(r.values.quality)}</span>
                <b>Ефективност {percent(r.values.oee)}</b>
              </span>
            ) : (
              <span className="entry-kpis">
                <b>Ефективност {percent(r.values.oee)}</b>
              </span>
            )
          ) : (
            <span className="entry-kpis pending">
              {open
                ? "Попълнете полетата, за да видите ефективността"
                : "Непопълнена"}
            </span>
          )}
          <ChevronDown className="entry-chevron" size={16} />
        </button>
        {canRemove && (
          <button
            type="button"
            className="icon-button"
            aria-label={`Премахни смяна ${index + 1}`}
            onClick={onRemove}
          >
            <Trash2 size={15} />
          </button>
        )}
      </header>
      <Unfold open={open}>
      <div className="entry-grid">
        <Field label="Дата" hint="Денят, в който е започнала смяната" error={r.errors.date}>
          <span className="entry-input">
            <input
              aria-label={`Дата · смяна ${index + 1}`}
              type="date"
              value={shift.date}
              onChange={(e) => set({ date: e.target.value })}
            />
            <CalendarDays size={14} />
          </span>
        </Field>
        <Field
          label="Смяна"
          hint="При 2 или 3 смени на ден изберете A, B или C"
        >
          <select
            aria-label={`Смяна · смяна ${index + 1}`}
            value={shift.shift}
            onChange={(e) => set({ shift: e.target.value as ShiftName })}
          >
            {shiftNames.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        {num("plannedMinutes", "Планирано време", "Пример: 480 – смяна от 8 часа", "мин")}
        {num("speed", "Номинална скорост", "Пример: 420 – ряза 140 × 3 капки", "бр./мин")}
        {num("total", "Произведени общо", "Пример: 172 800 – всичко излязло от линията", "бр.")}
        {num("good", "Годни", "Празно = всички са годни. Пример: 171 500", "бр.")}
        {num(
          "unplannedStopMinutes",
          "Непланиран престой",
          "Повреди и аварии. Празно = 0. Пример: 45",
          "мин",
        )}
      </div>
      <button
        type="button"
        className={`entry-more ${more ? "open" : ""}`}
        aria-expanded={more}
        onClick={() => setMore((v) => !v)}
      >
        <ChevronDown size={14} /> Допълнителни полета
      </button>
      <Unfold open={more}>
        <div className="entry-grid">
          <Field
            label="Име на смяната"
            hint="По желание. Пример: Нощна, екип Иванов"
            wide
          >
            <input
              aria-label={`Име · смяна ${index + 1}`}
              value={shift.name}
              maxLength={60}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          {num(
            "plannedStopMinutes",
            "Планиран престой",
            "Смяна на артикул, почистване. Пример: 30",
            "мин",
          )}
          {num(
            "slowMinutes",
            "Бавна работа",
            "Минути под номиналната скорост. Пример: 20",
            "мин",
          )}
        </div>
      </Unfold>
      </Unfold>
    </article>
  );
}

function StopCard({
  stop,
  index,
  onChange,
  onRemove,
}: {
  stop: ManualStop;
  index: number;
  onChange: (s: ManualStop) => void;
  onRemove: () => void;
}) {
  const r = evaluateStop(stop);
  // An empty field is not a mistake yet; saving names what is missing.
  const error = (key: keyof ManualStop) =>
    stop[key] ? r.errors[key] : undefined;
  const set = (patch: Partial<ManualStop>) => onChange({ ...stop, ...patch });
  const n = index + 1;
  return (
    <article className="entry-card stop">
      <header>
        <span className="entry-index">
          <Timer size={13} />
        </span>
        <strong>Престой {n}</strong>
        <span className="entry-kpis">
          {r.minutes !== undefined ? <b>{r.minutes} мин.</b> : "Продължителността се изчислява сама"}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label={`Премахни престой ${n}`}
          onClick={onRemove}
        >
          <Trash2 size={15} />
        </button>
      </header>
      <div className="entry-grid">
        <Field label="Машина" hint="Пример: IS автомат 301" error={error("machine")}>
          <input
            aria-label={`Машина · престой ${n}`}
            value={stop.machine}
            list="entry-machines"
            onChange={(e) => set({ machine: e.target.value })}
          />
        </Field>
        <Field label="Дата" hint="Денят на началото" error={error("date")}>
          <input
            aria-label={`Дата · престой ${n}`}
            type="date"
            value={stop.date}
            onChange={(e) => set({ date: e.target.value })}
          />
        </Field>
        <Field label="Начало" hint="Пример: 10:30" error={error("startTime")}>
          <input
            aria-label={`Начало · престой ${n}`}
            type="time"
            value={stop.startTime}
            onChange={(e) => set({ startTime: e.target.value })}
          />
        </Field>
        <Field
          label="Край"
          hint="Пример: 10:42. По-ранен час = следващия ден"
          error={error("endTime")}
        >
          <input
            aria-label={`Край · престой ${n}`}
            type="time"
            value={stop.endTime}
            onChange={(e) => set({ endTime: e.target.value })}
          />
        </Field>
        <Field label="Тип" hint="Дали влиза в загубите" error={error("type")}>
          <select
            aria-label={`Тип · престой ${n}`}
            value={stop.type}
            onChange={(e) => set({ type: e.target.value as ManualStop["type"] })}
          >
            {stopTypes.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Група" hint="Вид на причината" error={error("group")}>
          <select
            aria-label={`Група · престой ${n}`}
            value={stop.group}
            onChange={(e) => set({ group: e.target.value })}
          >
            {stopGroups.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Причина"
          hint="Пример: Смяна на калъп"
          error={error("cause")}
          wide
        >
          <input
            aria-label={`Причина · престой ${n}`}
            value={stop.cause}
            onChange={(e) => set({ cause: e.target.value })}
          />
        </Field>
        <Field label="Продукт" hint="Пример: Буркан 212 ml" error={error("product")}>
          <input
            aria-label={`Продукт · престой ${n}`}
            value={stop.product}
            onChange={(e) => set({ product: e.target.value })}
          />
        </Field>
        <Field label="Бележка" hint="По желание">
          <input
            aria-label={`Бележка · престой ${n}`}
            value={stop.note}
            onChange={(e) => set({ note: e.target.value })}
          />
        </Field>
      </div>
    </article>
  );
}

/** A box for rows copied from Excel; each line becomes one shift card. */
function PasteBox({
  onRead,
}: {
  onRead: (shifts: ManualShift[]) => number;
}) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    [result, setResult] = useState<{
      count: number;
      skipped: number;
      errors: string[];
    } | null>(null);
  function read(rows: string) {
    const r = parsePastedShifts(rows);
    const count = r.shifts.length ? onRead(r.shifts) : 0;
    setResult({
      count,
      skipped: r.shifts.length - count,
      errors: r.errors.length || r.shifts.length
        ? r.errors
        : ["Няма редове със смени. Копирайте и редовете под заглавието."],
    });
    setText(r.shifts.length && !r.errors.length ? "" : rows);
  }
  return (
    <div className={`entry-paste ${open ? "open" : ""}`}>
      <button
        type="button"
        className="entry-paste-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ClipboardPaste size={16} />
        <span>
          <strong>Постави редове от Excel</strong>
          <small>Копирай много смени наведнъж и ги постави тук.</small>
        </span>
        <ChevronDown size={15} />
      </button>
      <Unfold open={open}>
        <div className="entry-paste-body">
          <p>
            Ако копирате и заглавния ред, колоните може да са в произволен ред.
            Без заглавие: <b>Дата</b> · <b>Смяна</b> (A/B/C или празно) ·{" "}
            <b>Планирано, мин</b> · <b>Скорост, бр./мин</b> ·{" "}
            <b>Произведени</b> · <b>Годни</b> · <b>Непланиран престой, мин</b>
          </p>
          <textarea
            aria-label="Редове от Excel"
            autoFocus
            rows={5}
            value={text}
            placeholder={"10.12.2026\tB\t480\t400\t172800\t\t45"}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              if (text.trim()) return;
              e.preventDefault();
              read(e.clipboardData.getData("text"));
            }}
          />
          <div className="entry-actions">
            <button
              type="button"
              className="button primary"
              disabled={!text.trim()}
              onClick={() => read(text)}
            >
              Прочети редовете
            </button>
          </div>
          {result && (
            <div className="entry-paste-result" role="status">
              {result.count > 0 && (
                <p className="ok">Добавени смени: {result.count}.</p>
              )}
              {result.skipped > 0 && (
                <p>Пропуснати като еднакви: {result.skipped}.</p>
              )}
              {result.errors.map((e) => (
                <p className="bad" key={e}>
                  {e}
                </p>
              ))}
            </div>
          )}
        </div>
      </Unfold>
    </div>
  );
}

/** Shifts and stops typed in field by field, with hints and checks. */
export function ManualEntry({
  shifts,
  stops,
  product,
  knownMachines = [],
  onChange,
}: {
  shifts: ManualShift[];
  stops: ManualStop[];
  product: string;
  knownMachines?: string[];
  onChange: (shifts: ManualShift[], stops: ManualStop[]) => void;
}) {
  const machines = [...new Set([...knownMachines, ...stops.map((s) => s.machine.trim())].filter(Boolean))];
  const last = shifts.at(-1);
  const [openId, setOpenId] = useState<string | null>(last?.id ?? null);
  // The open card is gone after a save or a removal: open the last one.
  const shownId =
    openId && !shifts.some((s) => s.id === openId) ? last?.id : openId;
  const cards = useRef<HTMLElement>(null);
  const [focusId, setFocusId] = useState("");
  useEffect(() => {
    if (!focusId) return;
    const numbers = [
      ...(cards.current?.querySelectorAll<HTMLInputElement>(
        ".entry-card.open input[inputmode=decimal]",
      ) ?? []),
    ];
    numbers.find((input) => !input.value)?.focus();
  }, [focusId]);
  const addNext = () => {
    const next = emptyShift(last);
    add([...shifts, next]);
    setFocusId(next.id);
  };
  const add = (next: ManualShift[]) => {
    const unique = withoutRepeats(next);
    setOpenId(unique.at(-1)?.id ?? null);
    onChange(unique, stops);
    return unique.length;
  };
  return (
    <div className="manual-entry">
      <section ref={cards} id="shift-entry" tabIndex={-1}>
        <div className="entry-section-head">
          <h4>Смени</h4>
          <small>
            Enter минава на следващото поле, а накрая отваря следващата смяна.
          </small>
        </div>
        <PasteBox
          onRead={(read) => {
            const typed = shifts.filter((s) => !isBlankShift(s));
            return add([...typed, ...read]) - typed.length;
          }}
        />
        {shifts.map((s, i) => (
          <ShiftCard
            key={s.id}
            shift={s}
            index={i}
            canRemove={shifts.length > 1}
            open={shownId === s.id}
            onToggle={() => setOpenId(shownId === s.id ? null : s.id)}
            onChange={(next) =>
              onChange(shifts.map((x) => (x.id === s.id ? next : x)), stops)
            }
            onRemove={() => onChange(shifts.filter((x) => x.id !== s.id), stops)}
            onDone={() => {
              const next = shifts[i + 1];
              if (!next) return addNext();
              setOpenId(next.id);
              setFocusId(next.id);
            }}
          />
        ))}
        <div className="entry-actions">
          <button
            type="button"
            className="button subtle"
            onClick={addNext}
          >
            <Plus size={14} /> Добави следваща смяна
          </button>
        </div>
      </section>
      <section>
        <div className="entry-section-head">
          <h4>Престои по събития</h4>
          <small>
            По желание. С тях работи „Диагностика“ и машините се разпознават
            сами.
          </small>
        </div>
        <datalist id="entry-machines">
          {machines.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        {stops.map((s, i) => (
          <StopCard
            key={s.id}
            stop={s}
            index={i}
            onChange={(next) =>
              onChange(shifts, stops.map((x) => (x.id === s.id ? next : x)))
            }
            onRemove={() => onChange(shifts, stops.filter((x) => x.id !== s.id))}
          />
        ))}
        <div className="entry-actions">
          <button
            type="button"
            className="button subtle"
            onClick={() =>
              onChange(shifts, [
                ...stops,
                emptyStop(product, stops.at(-1), last?.date),
              ])
            }
          >
            <Plus size={14} /> Добави престой
          </button>
        </div>
      </section>
    </div>
  );
}

/** Main period and comparison period, each with its own shifts and stops. */
export function PeriodEntry({
  periods,
  product,
  knownMachines,
  onChange,
}: {
  periods: ManualPeriods;
  product: string;
  knownMachines?: string[];
  onChange: (periods: ManualPeriods) => void;
}) {
  const [period, setPeriod] = useState<Period>("before");
  const current = periods[period];
  return (
    <>
      <div className="segmented entry-periods" role="tablist">
        {(["before", "after"] as const).map((p) => (
          <button
            type="button"
            role="tab"
            key={p}
            aria-selected={period === p}
            className={period === p ? "active" : ""}
            onClick={() => setPeriod(p)}
          >
            {periodLabels[p]}
            {p === "after" && <em>по желание</em>}
            {!isBlankPeriod(periods[p]) && (
              <b>
                {periods[p].shifts.filter((s) => !isBlankShift(s)).length +
                  periods[p].stops.length}
              </b>
            )}
          </button>
        ))}
      </div>
      {period === "after" && (
        <p className="muted entry-period-note">
          Смени след подобрение, например след смяна на калъпите. Приложението
          сравнява двата периода. Оставете празно, ако нямате такъв.
        </p>
      )}
      <ManualEntry
        key={period}
        shifts={current.shifts}
        stops={current.stops}
        product={product}
        knownMachines={knownMachines}
        onChange={(shifts, stops) =>
          onChange({ ...periods, [period]: { shifts, stops } })
        }
      />
    </>
  );
}

/** A titled section with a count that opens and closes with an arrow. */
export function Collapsible({
  title,
  count,
  hint,
  startOpen = false,
  children,
}: {
  title: string;
  count?: number | string;
  hint?: string;
  startOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div
      className={`fold ${open ? "open" : ""}`}
      onInvalidCapture={(e) => {
        // A wrong field in a folded part would stop the form without a word.
        if (open) return;
        const field = e.target as HTMLInputElement,
          body = e.currentTarget.querySelector(".fold-body")!;
        setOpen(true);
        // Said once the part is open: before that the field is not at its place yet.
        requestAnimationFrame(() =>
          Promise.allSettled(body.getAnimations().map((a) => a.finished)).then(
            () => (field.form ?? field).reportValidity(),
          ),
        );
      }}
    >
      <button
        type="button"
        className="fold-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>
          <strong>{title}</strong>
          {hint && <small>{hint}</small>}
        </span>
        {count !== undefined && <span className="fold-count">{count}</span>}
        <ChevronDown className="fold-chevron" size={16} />
      </button>
      <div className="fold-body">
        <div>{children}</div>
      </div>
    </div>
  );
}
