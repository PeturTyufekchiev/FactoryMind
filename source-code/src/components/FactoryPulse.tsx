import type { CSSProperties } from "react";
import { Activity } from "lucide-react";
import type { Shift } from "../domain/data";
import { metrics } from "../domain/analytics";
import { percent } from "./ui";

const RING = 2 * Math.PI * 52;
const SPARK_POINTS = 30;

/** Points of a small line chart of OEE per shift, oldest first. */
export function sparkline(rows: readonly Shift[], width = 220, height = 56) {
  const values = [...rows]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-SPARK_POINTS)
    .map((r) => r.oee)
    .filter((v) => Number.isFinite(v));
  if (values.length < 2) return "";
  const min = Math.min(...values),
    max = Math.max(...values),
    span = max - min || 1;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - 4 - ((v - min) / span) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

/**
 * The overview at a glance: the selected period's OEE as a filling ring, its
 * three parts as bars and the recent shifts as a line. Uses the same
 * calculations as the indicators below it; nothing new is computed.
 */
export function FactoryPulse({ shifts }: { shifts: Shift[] }) {
  const m = metrics(shifts);
  const oee = m.meanOee;
  const points = sparkline(shifts);
  const parts = [
    { label: "Наличност", value: m.availability },
    { label: "Производителност", value: m.performance },
    { label: "Качество", value: m.quality },
  ];
  return (
    <section className="factory-pulse" aria-label="Пулс на фабриката">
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
        </svg>
        <div>
          <strong>{oee === null ? "—" : percent(oee)}</strong>
          <small>OEE</small>
        </div>
      </div>
      <div className="pulse-body">
        <span className="pulse-title">
          <Activity size={15} aria-hidden="true" /> Пулс на фабриката
          <span className="pulse-beat" aria-hidden="true" />
        </span>
        <div className="pulse-parts">
          {parts.map((part, index) => (
            <div key={part.label}>
              <span>{part.label}</span>
              <i>
                <b
                  style={
                    {
                      "--part": `${Math.min(100, Math.max(0, (part.value ?? 0) * 100))}%`,
                      animationDelay: `${0.15 + index * 0.12}s`,
                    } as CSSProperties
                  }
                />
              </i>
              <strong>{part.value === null ? "—" : percent(part.value)}</strong>
            </div>
          ))}
        </div>
      </div>
      {points && (
        <div className="pulse-spark">
          <small>OEE по смени · последните {Math.min(SPARK_POINTS, shifts.length)}</small>
          <svg viewBox="0 0 220 56" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={points} pathLength={1} />
          </svg>
        </div>
      )}
    </section>
  );
}
