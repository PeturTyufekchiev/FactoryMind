import { CalendarDays, TrendingDown, TrendingUp } from "lucide-react";
import type { Downtime, Shift } from "../domain/data";
import { weeklySummary } from "../domain/weekly-summary";
import { uiLocale } from "../i18n/translate";
import { number, percent } from "./ui";

function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(uiLocale(), {
    day: "numeric",
    month: "short",
  });
}

function Change({ value, format }: { value: number | null; format: (v: number) => string }) {
  if (value === null) return <small className="weekly-change">няма предишна седмица</small>;
  const Icon = value >= 0 ? TrendingUp : TrendingDown;
  return (
    <small className={`weekly-change ${value > 0 ? "up" : value < 0 ? "down" : ""}`}>
      <Icon size={12} aria-hidden="true" /> {value > 0 ? "+" : ""}
      {format(value)} спрямо предишната седмица
    </small>
  );
}

/** The newest week of data in a few lines, on the overview. */
export function WeeklySummary({ shifts, stops }: { shifts: Shift[]; stops: Downtime[] }) {
  const s = weeklySummary(shifts, stops);
  if (!s) return null;
  return (
    <section className="weekly-summary" aria-label="Седмично резюме">
      <header>
        <span className="weekly-icon" aria-hidden="true">
          <CalendarDays size={18} />
        </span>
        <div>
          <strong>Седмично резюме</strong>
          <small>
            {shortDate(s.from)} – {shortDate(s.to)} · {s.shifts}{" "}
            {s.shifts === 1 ? "смяна" : "смени"} · последната седмица в данните
          </small>
        </div>
      </header>
      <div className="weekly-grid">
        <div>
          <span>Средна ефективност</span>
          <strong>{percent(s.oee)}</strong>
          <Change value={s.oeeChange} format={(v) => `${number(v * 100, 1)} п.п.`} />
        </div>
        <div>
          <span>Добра продукция</span>
          <strong>{number(s.good)} бр.</strong>
          <Change value={s.goodChange} format={(v) => `${number(v)} бр.`} />
        </div>
        <div>
          <span>Непланиран престой</span>
          <strong>{number(s.unplannedMinutes)} мин.</strong>
          <small className="weekly-change">
            {s.topLocation ? (
              <>
                <span>най-много:</span> {s.topLocation.name}
              </>
            ) : s.unplannedMinutes ? (
              "машината не е посочена"
            ) : (
              "без непланирани спирания"
            )}
          </small>
        </div>
        <div>
          <span>Най-честа причина</span>
          <strong className="weekly-cause">{s.topCause?.name ?? "—"}</strong>
          {s.topCause && (
            <small className="weekly-change">
              {number(s.topCause.minutes)} мин. · {s.topCause.count}{" "}
              {s.topCause.count === 1 ? "път" : "пъти"}
            </small>
          )}
        </div>
      </div>
    </section>
  );
}
