import { flushSync } from "react-dom";
import { deviceStore } from "../lib/consent";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Pause, Play, RotateCcw, Swords } from "lucide-react";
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
import { BaseMachinesNote } from "./GenericEquipmentNotice";

interface Pair {
  /** The two lines these states belong to: with other machines they cannot be drawn. */
  key: string;
  base: SimState;
  alternative: SimState;
}

const failures = (state: SimState) =>
  state.machines.reduce((sum, m) => sum + m.failures, 0);

function start(key: string, base: SimConfig, alternative: SimConfig): Pair {
  return {
    key,
    base: createSimulation(base),
    alternative: createSimulation(alternative),
  };
}

/**
 * The baseline and the experiment run at the same time, side by side, with the
 * same simulation the rest of the app uses. Only for watching: the numbers in
 * the comparison report below remain the reference.
 */
export function LiveComparison({
  base,
  alternative,
  alternativeTitle = "Вашият експеримент",
}: {
  base: SimConfig;
  alternative: SimConfig;
  alternativeTitle?: string;
}) {
  const key = useMemo(
    () => JSON.stringify([base, alternative]),
    [base, alternative],
  );
  const [states, setPair] = useState<Pair | null>(null);
  const pair = states?.key === key ? states : null;
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(60);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(0);
  const fractional = useRef(0);
  const lanesRef = useRef<HTMLDivElement>(null);
  const ready = pair !== null;

  // Tall layouts scroll inside each lane; both lanes scroll together so the
  // same station always sits side by side.
  useEffect(() => {
    const root = lanesRef.current;
    if (!root || !ready) return;
    const views = [...root.querySelectorAll<HTMLElement>(".factory-viewport")];
    let syncing = false;
    const offs = views.map((view) => {
      const follow = () => {
        if (syncing) return;
        syncing = true;
        for (const other of views)
          if (other !== view) {
            other.scrollTop = view.scrollTop;
            other.scrollLeft = view.scrollLeft;
          }
        requestAnimationFrame(() => {
          syncing = false;
        });
      };
      view.addEventListener("scroll", follow, { passive: true });
      return () => view.removeEventListener("scroll", follow);
    });
    return () => offs.forEach((off) => off());
  }, [ready]);

  useEffect(() => {
    setRunning(false);
    fractional.current = 0;
    try {
      setPair(start(key, base, alternative));
      setError("");
    } catch (e) {
      setPair(null);
      setError((e as Error).message);
    }
    // The configs are compared by value through the key.
  }, [key]);

  const limit = Math.round(alternative.durationMinutes * 60);
  useEffect(() => {
    if (!running) return;
    unlock("live-race");
    const timer = window.setInterval(() => {
      fractional.current += speed / 10;
      const step = Math.floor(fractional.current);
      fractional.current -= step;
      if (!step) return;
      setPair((current) => {
        if (current?.key !== key) return current;
        try {
          return {
            key,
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
  }, [running, speed, key]);

  const seconds = pair
    ? Math.max(pair.base.seconds, pair.alternative.seconds)
    : 0;
  useEffect(() => {
    if (seconds >= limit) setRunning(false);
  }, [seconds, limit]);

  const lanes = pair
    ? [
        { title: "Базов сценарий", config: base, state: pair.base },
        { title: alternativeTitle, config: alternative, state: pair.alternative },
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
              setPair(start(key, base, alternative));
              setError("");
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
            {difference ? (
              <>
                {difference > 0 ? "+" : ""}
                {number(difference)} годни бр. за сценария
              </>
            ) : (
              "Наравно"
            )}
          </span>
        )}
      </div>
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
      <div className="live-comparison-lanes" ref={lanesRef}>
        {lanes.map((lane, i) => (
          <section key={i} className="live-lane">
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
      <BaseMachinesNote configs={[base, alternative]} />
      <p className="micro muted">
        Двете линии ползват същия модел и seed като отчета за сравнение. Това е
        хипотетичен модел, не реално производство.
      </p>
    </div>
  );
}

const OPEN_KEY = "factorymind.liveComparison.open";

/**
 * The simulator's optional side-by-side view: the baseline next to the
 * scenario the simulator runs. Folded away by default; the choice is kept.
 */
export function LiveComparisonSection({
  base,
  current,
  scenarioName,
  onOpenLab,
}: {
  base: SimConfig;
  current: SimConfig;
  scenarioName: string | null;
  onOpenLab: () => void;
}) {
  const [open, setOpen] = useState(() => {
    try {
      return deviceStore.getItem(OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [shown, setShown] = useState(open);
  const same = JSON.stringify(base) === JSON.stringify(current);
  return (
    <details
      className="live-comparison-section"
      open={open}
      onToggle={(e) => {
        const next = e.currentTarget.open;
        setOpen(next);
        setShown(next);
        try {
          deviceStore.setItem(OPEN_KEY, next ? "1" : "0");
        } catch {
          /* The choice is kept for this visit only. */
        }
      }}
    >
      {/* The content is there before the strip starts to open: the way down is measured from it. */}
      <summary onClick={() => flushSync(() => setShown(true))}>
        <span className="live-comparison-icon" aria-hidden="true">
          <Swords size={17} />
        </span>
        <span>
          <strong>Сравнение на две симулации в реално време</strong>
          <small>
            Базовият сценарий и този в симулатора, един до друг
          </small>
        </span>
        <ChevronDown size={18} className="live-comparison-chevron" aria-hidden="true" />
      </summary>
      {shown &&
        (same ? (
          <div className="live-comparison-empty">
            <Note>
              Машините в симулатора са с базовите си стойности, затова двете
              линии биха били еднакви. Времето и seed важат и за двете.
              Променете машина в Scenario Lab и сравнението ще се появи тук.
            </Note>
            <button type="button" className="button subtle" onClick={onOpenLab}>
              Към Scenario Lab <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          <LiveComparison
            base={base}
            alternative={current}
            alternativeTitle={scenarioName ?? "Текущи стойности"}
          />
        ))}
    </details>
  );
}
