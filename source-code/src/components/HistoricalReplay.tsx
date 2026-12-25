import { useEffect, useMemo, useState } from "react";
import type { Downtime } from "../domain/data";
import { activeEvents, replayEvents } from "../domain/replay";
import { uiLocale } from "../i18n/translate";
import { useFactory } from "../lib/factory-context";
import { stopPlace } from "./HistoricalPages";
import { Panel, Note, Empty } from "./ui";
const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(uiLocale(), {
    dateStyle: "medium",
    timeZone: "UTC",
  });
export function HistoricalReplay({ stops }: { stops: Downtime[] }) {
  const factory = useFactory(),
    place = (location: string) => stopPlace(factory, location);
  const events = useMemo(() => replayEvents(stops), [stops]);
  const dates = [...new Set(events.map((e) => e.row.start.slice(0, 10)))];
  const [date, setDate] = useState(""),
    [cursor, setCursor] = useState(0),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(10);
  const selected = dates.includes(date) ? date : dates[0];
  const day = events.filter((e) => e.row.start.slice(0, 10) === selected),
    start = day[0]?.start ?? 0,
    end = Math.max(start + 1, ...day.map((e) => e.end)),
    minute = start + Math.min(cursor, end - start),
    active = activeEvents(events, minute);
  useEffect(() => {
    setCursor(0);
    setPlaying(false);
  }, [selected, stops]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      frame = requestAnimationFrame(function move(now) {
        const minutes = ((now - last) / 1000) * speed;
        last = now;
        setCursor((v) => Math.min(v + minutes, end - start));
        frame = requestAnimationFrame(move);
      });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, end, start]);
  const over = cursor >= end - start;
  useEffect(() => {
    if (over) setPlaying(false);
  }, [over]);
  const clock = (value: number) =>
    new Date(value * 60000).toISOString().slice(11, 16);
  return (
    <Panel title="Историческо възпроизвеждане">
      <Note>
        Възпроизвеждат се записаните времеви интервали на престой, без да се
        измисля движение на продукцията. Часовете са местни за източника, без
        потвърдена часова зона. Без събитие не означава доказано работеща
        машина. Закръглените начало/край може да се различават от записаната
        продължителност.
      </Note>
      {!day.length ? (
        <Empty>Няма валидни времеви интервали за възпроизвеждане.</Empty>
      ) : (
        <>
          <div className="am-toolbar">
            <label>
              Ден на възпроизвеждане
              <select
                aria-label="Ден на възпроизвеждане"
                value={selected}
                onChange={(e) => setDate(e.target.value)}
              >
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {dayLabel(d)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Скорост
              <select
                aria-label="Скорост на възпроизвеждане"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              >
                {[1, 10, 60].map((n) => (
                  <option value={n} key={n}>
                    {n} мин./сек.
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button primary"
              onClick={() => {
                if (over) setCursor(0);
                setPlaying(!playing);
              }}
            >
              {playing ? "Пауза" : "Пусни историята"}
            </button>
            <button
              className="button subtle"
              onClick={() => {
                setCursor(0);
                setPlaying(false);
              }}
            >
              В началото
            </button>
            <strong>
              {dayLabel(selected)} · {clock(minute)}
            </strong>
          </div>
          <input
            style={{ width: "100%", accentColor: "var(--cyan)" }}
            type="range"
            aria-label="Момент от историята"
            min="0"
            max={end - start}
            step="1"
            value={Math.round(Math.min(cursor, end - start))}
            onChange={(e) => {
              setCursor(Number(e.target.value));
              setPlaying(false);
            }}
          />
          <div className="replay-timeline">
            {[...new Set(day.map((e) => e.row.location))].map((location) => (
              <div key={location}>
                <strong>{place(location)}</strong>
                <div>
                  {day
                    .filter((e) => e.row.location === location)
                    .map((e) => (
                      <span
                        title={`${e.row.start} – ${e.row.end}: ${e.row.cause}`}
                        key={e.row.sourceRow}
                        className={`${e.row.type === "Unplanned" ? "unplanned" : ""} ${active.includes(e) ? "now" : ""}`}
                        style={{
                          left: `${((e.start - start) / (end - start)) * 100}%`,
                          width: `${Math.max(0.3, ((e.end - e.start) / (end - start)) * 100)}%`,
                        }}
                      />
                    ))}
                  <i
                    style={{
                      left: `${((minute - start) / (end - start)) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="replay-legend">
            <i className="unplanned" /> <span>Непланиран престой</span>
            <i /> <span>Планиран престой</span>
          </p>
          <h3>Записани събития в избрания момент</h3>
          {active.length ? (
            active.map((e) => (
              <p key={e.row.sourceRow}>
                {place(e.row.location)} · {e.row.cause} · {e.row.minutes} мин. · ред{" "}
                {e.row.sourceRow}
              </p>
            ))
          ) : (
            <p className="muted">
              Няма записан престой в този момент. Работното състояние е
              неизвестно.
            </p>
          )}
        </>
      )}
    </Panel>
  );
}
