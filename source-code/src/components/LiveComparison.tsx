import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import {
  advanceSimulation,
  createSimulation,
  type SimConfig,
  type SimState,
} from "../domain/simulation";
import { FactoryLine } from "./FactoryLine";
import { Note, number } from "./ui";
import { formatCountdown } from "../domain/repair-progress";
import { unlock } from "../lib/achievements";

interface Pair {
  base: SimState;
  alternative: SimState;
}

const failures = (state: SimState) =>
  state.machines.reduce((sum, m) => sum + m.failures, 0);

function start(base: SimConfig, alternative: SimConfig): Pair {
  return { base: createSimulation(base), alternative: createSimulation(alternative) };
}

/**
 * The baseline and the experiment run at the same time, side by side, with the
 * same simulation the rest of the app uses. Only for watching: the numbers in
 * the comparison report below remain the reference.
 */
export function LiveComparison({
  base,
  alternative,
}: {
  base: SimConfig;
  alternative: SimConfig;
}) {
  const key = useMemo(
    () => JSON.stringify([base, alternative]),
    [base, alternative],
  );
  const [pair, setPair] = useState<Pair | null>(null);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(60);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(0);
  const fractional = useRef(0);

  useEffect(() => {
    setRunning(false);
    fractional.current = 0;
    try {
      setPair(start(base, alternative));
      setError("");
    } catch (e) {
      setPair(null);
      setError((e as Error).message);
    }
    // The configs are compared by value through the key.
  }, [key]);

  const limit = Math.round(
    Math.max(base.durationMinutes, alternative.durationMinutes) * 60,
  );
  useEffect(() => {
    if (!running) return;
    unlock("live-race");
    const timer = window.setInterval(() => {
      fractional.current += speed / 10;
      const step = Math.floor(fractional.current);
      fractional.current -= step;
      if (!step) return;
      setPair((current) => {
        if (!current) return current;
        try {
          return {
            base: advanceSimulation(base, current.base, step),
            alternative: advanceSimulation(alternative, current.alternative, step),
          };
        } catch (e) {
          setError((e as Error).message);
          setRunning(false);
          return current;
        }
      });
    }, 100);
    return () => clearInterval(timer);
  }, [running, speed, base, alternative]);

  const seconds = pair
    ? Math.max(pair.base.seconds, pair.alternative.seconds)
    : 0;
  useEffect(() => {
    if (seconds >= limit) setRunning(false);
  }, [seconds, limit]);

  const lanes = pair
    ? [
        { title: "Базов сценарий", config: base, state: pair.base },
        { title: "Вашият експеримент", config: alternative, state: pair.alternative },
      ]
    : [];
  const difference = pair ? pair.alternative.good - pair.base.good : 0;

  return (
    <div className="live-comparison">
      <div className="live-comparison-bar">
        <button
          className="button primary"
          disabled={!pair || seconds >= limit}
          onClick={() => setRunning((value) => !value)}
        >
          {running ? <Pause size={15} /> : <Play size={15} />}{" "}
          {running ? "Пауза" : "Пусни двете"}
        </button>
        <button
          className="icon-button"
          aria-label="Започни отначало"
          title="Започни отначало"
          onClick={() => {
            setRunning(false);
            fractional.current = 0;
            try {
              setPair(start(base, alternative));
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <RotateCcw size={16} />
        </button>
        <select
          aria-label="Скорост на сравнението"
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
        >
          <option value={10}>10× скорост</option>
          <option value={60}>60× скорост</option>
          <option value={300}>300× скорост</option>
        </select>
        <span className="live-clock">
          {formatCountdown(seconds)} <small>/ {formatCountdown(limit)}</small>
        </span>
        {pair && (
          <span
            className={`live-difference ${difference > 0 ? "up" : difference < 0 ? "down" : ""}`}
          >
            {difference > 0 ? "+" : ""}
            {number(difference)} годни бр. за експеримента
          </span>
        )}
      </div>
      {error && <Note tone="error">{error}</Note>}
      <div className="live-comparison-lanes">
        {lanes.map((lane) => (
          <section key={lane.title} className="live-lane">
            <header>
              <strong>{lane.title}</strong>
              <span>
                {number(lane.state.good)} <small>годни</small> ·{" "}
                {number(lane.state.scrap)} <small>брак</small> ·{" "}
                {failures(lane.state)}{" "}
                <small>{failures(lane.state) === 1 ? "отказ" : "откази"}</small>
              </span>
            </header>
            <FactoryLine
              config={lane.config}
              state={lane.state}
              selected={selected}
              onSelect={setSelected}
              compact
              animate={running}
            />
          </section>
        ))}
      </div>
      <p className="micro muted">
        Двете линии ползват същия модел и seed като отчета за сравнение. Това е
        хипотетичен модел, не реално производство.
      </p>
    </div>
  );
}
