import type { CSSProperties, ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { uiLocale } from "../i18n/translate";
import type { Downtime, Shift } from "../domain/data";
import {
  diagnostics,
  losses,
  metrics,
  unknownLocation,
  type LossKind,
} from "../domain/analytics";
import { useFactory } from "../lib/factory-context";
import { stopPlace } from "./HistoricalPages";
import { number, percent } from "./ui";

const RING = 2 * Math.PI * 52;
/** The air between two parts of the ring. */
const GAP = 2;
const LABELS: Record<LossKind, string> = {
  stops: "Престой",
  speed: "Бавна работа",
  scrap: "Брак",
};

/**
 * The overview's one answer: how efficient the line is, where it loses most
 * and what to do about it. The same calculations as the pages behind it.
 */
export function FactoryPulse({
  shifts,
  stops,
  canAddStops,
  onNavigate,
}: {
  shifts: Shift[];
  stops: Downtime[];
  canAddStops: boolean;
  onNavigate: (page: string) => void;
}) {
  const factory = useFactory();
  const m = metrics(shifts);
  const oee = m.meanOee;
  const parts = losses(shifts);
  const worst = parts[0]?.share >= 0.005 ? parts[0].kind : null;
  // On the ring the losses share exactly what is missing to the full circle.
  const lost = parts.reduce((sum, part) => sum + part.share, 0),
    missing = 1 - Math.min(1, Math.max(0, oee ?? 0));
  let from = 1 - missing;
  const arcs = parts.map((part) => {
    const size = lost ? (part.share / lost) * missing : 0,
      start = from;
    from += size;
    return { kind: part.kind, start, size };
  });
  const { causes, locations } = diagnostics(stops);
  const cause = causes[0];
  const machine = locations.find((l) => l.name !== unknownLocation);
  const dates = shifts.map((r) => r.date).sort();
  const day = (date = "") =>
    new Date(`${date}T00:00:00`).toLocaleDateString(uiLocale(), {
      day: "numeric",
      month: "short",
    });
  const period = `${day(dates[0])} – ${day(dates.at(-1))} · ${shifts.length} ${shifts.length === 1 ? "смяна" : "смени"}`;
  const advice: Record<LossKind, { text: ReactNode; page: string; button: string }> = {
    stops: {
      text: (
        <>
          {/* The full stop is its own piece: English writes "h" and "min" without one. */}
          Линията е стояла {number(m.unplannedStops / 3600, 1)} ч{". "}
          {cause && (
            <>
              Главна причина: {cause.name}, {number(cause.minutes)} мин{". "}
            </>
          )}
          {machine ? (
            <>
              Най-дълго е спирало: {stopPlace(factory, machine.name)},{" "}
              {number(machine.minutes)} мин{". "}Започнете оттам.
            </>
          ) : (
            !cause &&
            "Избирайте причина за престоя при всяка смяна, за да видите откъде да започнете."
          )}
        </>
      ),
      page: cause ? "diagnostics" : canAddStops ? "data" : "analytics",
      button: cause
        ? "Виж причините"
        : canAddStops
          ? "Запиши престоите"
          : "Виж по смени",
    },
    speed: {
      text: "Линията работи под планираната си скорост. Проверете коя машина бави останалите.",
      page: "simulator",
      button: "Пусни симулатора",
    },
    scrap: {
      text: `${number(m.scrap)} бройки са бракувани. Вижте в кои смени бракът е най-голям.`,
      page: "analytics",
      button: "Виж по смени",
    },
  };
  return (
    <section className="factory-pulse" aria-label="Къде губите">
      <div className="pulse-ring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" className="pulse-ring-track" />
          <circle
            cx="60"
            cy="60"
            r="52"
            className="pulse-ring-value"
            strokeDasharray={RING}
            style={
              {
                "--pulse-offset": RING * (1 - Math.min(1, Math.max(0, oee ?? 0))),
                "--pulse-full": RING,
              } as CSSProperties
            }
            transform="rotate(-90 60 60)"
          />
          {worst &&
            arcs.map((arc, rank) => (
              <circle
                key={arc.kind}
                cx="60"
                cy="60"
                r="52"
                className="pulse-loss"
                data-rank={rank}
                style={{ "--rank": rank } as CSSProperties}
                strokeDasharray={`${Math.max(0, arc.size * RING - GAP)} ${RING}`}
                strokeDashoffset={-(arc.start * RING + GAP)}
                transform="rotate(-90 60 60)"
              />
            ))}
        </svg>
        <div>
          <strong>{oee === null ? "—" : percent(oee)}</strong>
          <small>Ефективност</small>
        </div>
      </div>
      <div className="pulse-body">
        {!shifts.length ? (
          <h2>Няма смени в избрания период</h2>
        ) : !worst ? (
          <>
            <small>{period}</small>
            <h2>Линията работи почти без загуби</h2>
          </>
        ) : (
          <>
            <small>{period}</small>
            <span className="pulse-lead">Най-много губите от</span>
            <h2>{LABELS[worst]}</h2>
            <p>{advice[worst].text}</p>
            <button
              type="button"
              className="button primary"
              onClick={() => onNavigate(advice[worst].page)}
            >
              {advice[worst].button} <ArrowRight size={15} />
            </button>
          </>
        )}
      </div>
      {parts.length > 0 && (
        <div className="pulse-parts">
          <small>Загуби от планираното време</small>
          {parts.map((part, index) => (
            <div
              key={part.kind}
              className={part.kind === worst ? "worst" : ""}
              data-rank={worst ? index : undefined}
            >
              <span>{LABELS[part.kind]}</span>
              <i>
                <b
                  style={
                    {
                      "--part": `${part.share * 100}%`,
                      animationDelay: `${0.15 + index * 0.12}s`,
                    } as CSSProperties
                  }
                />
              </i>
              <strong>{percent(part.share)}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
