import { useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarX2, ChevronDown } from "lucide-react";
import type { OpenBusiness } from "../lib/businesses";
import { confirmTranslated, uiLocale } from "../i18n/translate";
import {
  evaluateShift,
  nameOf,
  openingShift,
  shiftNames,
  stopReasons,
  type ShiftName,
  type WantedShift,
} from "../domain/manual-entry";
import { SavedShifts } from "./DatasetActivation";
import { Collapsible, Field, NumberInput } from "./ManualEntry";
import { SpokenNumbers } from "./SpokenNumbers";
import { locationLabel, PageHeading } from "./HistoricalPages";
import { Note, Panel, percent } from "./ui";
import { Unfold } from "./Unfold";

const day = (iso: string) => iso.split("-").reverse().join(".");

/** Says which usual shifts nobody entered; a tap opens the form on that shift. */
export function MissingShifts({
  shifts,
  onPick,
  onSkip,
}: {
  shifts: WantedShift[];
  onPick: (shift: WantedShift) => void;
  onSkip: () => void;
}) {
  if (!shifts.length) return null;
  return (
    <section className="missing-shifts" aria-label="Невъведени смени">
      <strong>
        <CalendarX2 size={20} aria-hidden="true" />
        {shifts.length === 1
          ? "Една смяна не е въведена"
          : `${shifts.length} смени не са въведени`}
      </strong>
      {shifts.map((s) => (
        <button
          key={s.date + s.shift}
          type="button"
          className="button subtle"
          onClick={() => onPick(s)}
        >
          {[day(s.date).slice(0, 5), nameOf({ name: "", ...s })].filter(Boolean).join(" · ")}
        </button>
      ))}
      <button type="button" className="text-button" onClick={onSkip}>
        Не сме работили
      </button>
    </section>
  );
}

/** One tap picks, a second tap on the same one takes it back. */
function Choice({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [string, string][];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="tap-choice">
      <legend>{label}</legend>
      {options.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(value === id ? "" : id)}
        >
          {name}
        </button>
      ))}
    </fieldset>
  );
}

/**
 * A member's own shift: three numbers. The date, letter, time and speed
 * continue from the last saved shift and open only when they need a change.
 */
export function ShiftEntry({
  business,
  wanted,
  onAdd,
}: {
  business: OpenBusiness;
  /** A missing shift someone tapped: the form opens on it. */
  wanted?: WantedShift | null;
  onAdd: (
    shift: ReturnType<typeof openingShift>,
    again: boolean,
    stop: { reason: string; machine: string },
  ) => Promise<boolean>;
}) {
  const saved = business.files.beforeOee?.text;
  const [shift, setShift] = useState(() => openingShift(saved)),
    [scrap, setScrap] = useState<number | null>(null),
    [stop, setStop] = useState({ reason: "", machine: "" }),
    [round, setRound] = useState(0),
    [heard, setHeard] = useState(0),
    [details, setDetails] = useState(shift.speed === null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  // After a save, here or by a colleague, an untouched form offers the next shift.
  const offered = useRef(shift);
  useEffect(() => {
    if (shift === offered.current && scrap === null)
      setShift((offered.current = openingShift(saved)));
  }, [saved, round]);
  useEffect(() => {
    if (wanted) setShift((s) => ({ ...s, ...wanted }));
  }, [wanted]);
  const entered = {
    ...shift,
    good: shift.total === null ? null : shift.total - (scrap ?? 0),
  };
  const r = evaluateShift(entered);
  const scrapError =
    scrap !== null && (!Number.isInteger(scrap) || scrap < 0)
      ? "Въведете цяло число бройки, 0 или повече."
      : scrap !== null && shift.total !== null && scrap > shift.total
        ? "Бракът не може да е повече от произведените."
        : undefined;
  const set = (patch: Partial<typeof shift>) => setShift({ ...shift, ...patch });
  const stood = (shift.unplannedStopMinutes ?? 0) > 0;
  const why = stood && stop.reason ? stop : { reason: "", machine: "" };
  const title = `${day(shift.date)}${nameOf(shift) ? ` · ${nameOf(shift)}` : ""}`;
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setMessage("");
    if (!r.values || scrapError) {
      if (r.errors.date || r.errors.speed || r.errors.plannedMinutes)
        setDetails(true);
      setError(
        shift.total === null
          ? "Въведете колко бройки са произведени."
          : "Проверете отбелязаните полета.",
      );
      return;
    }
    setBusy(true);
    try {
      let added: boolean;
      try {
        added = await onAdd(entered, false, why);
      } catch (e) {
        if ((e as { code?: string }).code !== "23505") throw e;
        if (
          !confirmTranslated(
            `Вече има запис за тази смяна. Да добавя ли и този като допълнителен?\n${title}`,
          )
        )
          return;
        added = await onAdd(entered, true, why);
      }
      setMessage(
        added
          ? `Записано: ${title} · ${shift.total!.toLocaleString(uiLocale())} бр. · ефективност ${percent(r.values.oee)}`
          : "Тази смяна вече е записана със същите числа. Нищо не е добавено.",
      );
      setShift(
        (offered.current = { ...shift, total: null, unplannedStopMinutes: null }),
      );
      setScrap(null);
      setStop({ reason: "", machine: "" });
      setRound(round + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="ВАШАТА СМЯНА"
        title="Смени"
        description="Три числа накрая на смяната и сте готови."
      />
      <Panel id="shift-entry" className="shift-entry">
        {message && (
          <div role="status">
            <Note>{message}</Note>
          </div>
        )}
        <form onSubmit={save} key={shift.id} noValidate>
          <button
            type="button"
            className={`entry-more shift-when ${details ? "open" : ""}`}
            aria-expanded={details}
            onClick={() => setDetails((v) => !v)}
          >
            <span>
              <strong>{title}</strong>
              {shift.plannedMinutes !== null && shift.speed !== null && (
                <small>
                  {`${shift.plannedMinutes} мин. · ${shift.speed.toLocaleString(uiLocale())} бр./мин.`}
                </small>
              )}
            </span>
            Промени <ChevronDown size={14} />
          </button>
          <Unfold open={details}>
            <div className="entry-grid">
              <Field
                label="Дата"
                hint="Денят, в който е започнала смяната"
                error={r.errors.date}
              >
                <input
                  type="date"
                  aria-label="Дата"
                  value={shift.date}
                  onChange={(e) => set({ date: e.target.value })}
                />
              </Field>
              <Field
                label="Смяна"
                hint="При 2 или 3 смени на ден изберете A, B или C"
              >
                <select
                  aria-label="Смяна"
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
              <Field
                label="Планирано време"
                hint="Пример: 480 – смяна от 8 часа"
                error={r.errors.plannedMinutes}
              >
                <NumberInput
                  label="Планирано време"
                  value={shift.plannedMinutes}
                  suffix="мин"
                  onChange={(v) => set({ plannedMinutes: v })}
                />
              </Field>
              <Field
                label="Номинална скорост"
                hint="Колко бройки в минута прави линията по план"
                error={shift.speed === null ? undefined : r.errors.speed}
              >
                <NumberInput
                  label="Номинална скорост"
                  value={shift.speed}
                  suffix="бр./мин"
                  onChange={(v) => set({ speed: v })}
                />
              </Field>
            </div>
          </Unfold>
          {/* The number fields keep their own text; a new key shows what was heard. */}
          <div className="entry-grid shift-numbers" key={heard}>
            <Field
              label="Произведени"
              hint="Всичко, излязло от линията"
              error={shift.total === null ? undefined : r.errors.total}
              warning={r.warnings.total}
            >
              <NumberInput
                label="Произведени"
                value={shift.total}
                suffix="бр."
                onChange={(v) => set({ total: v })}
              />
            </Field>
            <Field label="Брак" hint="Празно = няма брак" error={scrapError}>
              <NumberInput
                label="Брак"
                value={scrap}
                suffix="бр."
                onChange={setScrap}
              />
            </Field>
            <Field
              label="Престой"
              hint="Повреди и аварии. Празно = няма"
              error={r.errors.unplannedStopMinutes}
              warning={r.warnings.unplannedStopMinutes}
            >
              <NumberInput
                label="Престой"
                value={shift.unplannedStopMinutes}
                suffix="мин"
                onChange={(v) => set({ unplannedStopMinutes: v })}
              />
            </Field>
          </div>
          {stood && (
            <Choice
              label="Защо спря?"
              options={stopReasons}
              value={stop.reason}
              onChange={(reason) => setStop({ ...stop, reason })}
            />
          )}
          {why.reason && (
            <Choice
              label="Коя машина? По желание"
              options={business.profile.baseline.machines.map((m) => [
                m.name,
                locationLabel(m.name),
              ])}
              value={stop.machine}
              onChange={(machine) => setStop({ ...stop, machine })}
            />
          )}
          {error && (
            <div role="alert">
              <Note tone="error">{error}</Note>
            </div>
          )}
          <div className="shift-save">
            <button className="button primary" disabled={busy}>
              {busy ? "Записване…" : "Запази"}
            </button>
            {r.values && !scrapError && (
              <span>
                <small>Ефективност</small> <b>{percent(r.values.oee)}</b>
              </span>
            )}
          </div>
          <SpokenNumbers
            onHeard={(n) => {
              set({
                total: n.total ?? shift.total,
                unplannedStopMinutes: n.stop ?? shift.unplannedStopMinutes,
              });
              if (n.scrap !== undefined) setScrap(n.scrap);
              if (n.reason) setStop({ reason: n.reason, machine: "" });
              setHeard(heard + 1);
            }}
          />
        </form>
      </Panel>
      <SavedShifts files={business.files} />
      {!window.matchMedia("(display-mode: standalone)").matches && (
        <Collapsible
          title="Сложете FactoryMind на телефона"
          hint="Отваря се с икона и на цял екран, като приложение."
        >
          <ul className="phone-steps">
            <li>
              iPhone: отворете сайта в Safari, натиснете „Споделяне“ и добавете
              към началния екран.
            </li>
            <li>
              Android: отворете сайта в Chrome, натиснете трите точки и добавете
              към началния екран.
            </li>
          </ul>
        </Collapsible>
      )}
      <p className="micro muted">
        До всяка смяна пише кой я е въвел. Грешна смяна се поправя от
        администратора.
      </p>
    </>
  );
}
