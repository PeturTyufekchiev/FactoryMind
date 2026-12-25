import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  X,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  Activity,
  FileDown,
} from "lucide-react";
import type { SimConfig, SimState } from "../domain/simulation";
import { BaseMachinesNote } from "./GenericEquipmentNotice";
import type { summarizeSimulation } from "../domain/simulation-summary";
import { stopBars, type StopInterval } from "../domain/stop-timeline";
import { formatCountdown } from "../domain/repair-progress";
import { number, percent, Note, Kpi, DownloadButton } from "./ui";
import { uiLocale } from "../i18n/translate";
import { unlock } from "../lib/achievements";

/** Prints only the report; the browser's print window can save it as a PDF. */
function printReport() {
  const root = document.documentElement;
  root.classList.add("print-summary");
  window.addEventListener(
    "afterprint",
    () => root.classList.remove("print-summary"),
    { once: true },
  );
  unlock("pdf-report");
  window.print();
}
interface Analysis {
  base: SimState;
  summary: ReturnType<typeof summarizeSimulation>;
}
/** The answer in one line, before the numbers that prove it. */
export function Verdict({
  way,
  title,
  children,
}: {
  /** Above zero is good news, below is bad. */
  way: number;
  title: string;
  children: ReactNode;
}) {
  const Icon = way > 0 ? TrendingUp : way < 0 ? TrendingDown : CheckCircle2;
  return (
    <div
      className={`summary-verdict ${way >= 0 ? "success-text" : "warning-text"}`}
    >
      <Icon size={30} />
      <div>
        <strong>{title}</strong>
        <span>{children}</span>
      </div>
    </div>
  );
}
/** The difference with the base: its sign says which way, its colour whether that is good. */
export function Delta({
  value,
  higher,
  unit,
}: {
  value: number;
  higher: boolean;
  /** Without one the number stands beside another, and no change says nothing. */
  unit?: string;
}) {
  const same = Math.abs(value) < 0.005;
  if (same && !unit) return null;
  return (
    <span
      className={
        same ? "muted" : value > 0 === higher ? "success-text" : "warning-text"
      }
    >
      {value > 0 && !same ? "+" : ""}
      {number(value, 2)} {unit}
    </span>
  );
}
/** More or less good production than the base. */
export function GoodVerdict({
  delta,
  share,
}: {
  delta: number;
  share: number | null;
}) {
  return (
    <Verdict
      way={delta}
      title={
        delta > 0
          ? "Повече годна продукция"
          : delta < 0
            ? "По-малко годна продукция"
            : "Без промяна в годната продукция"
      }
    >
      {delta > 0 ? "+" : ""}
      {number(delta)} бр. · {percent(share)}{" "}
      <small>спрямо базовия сценарий</small>
    </Verdict>
  );
}
export function SimulationSummary({
  config,
  baseline,
  state,
  stops,
  onClose,
}: {
  config: SimConfig;
  baseline: SimConfig;
  state: SimState;
  stops: StopInterval[];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null),
    [error, setError] = useState("");
  useLayoutEffect(() => {
    const opener = document.activeElement as HTMLElement;
    dialog.current?.showModal();
    close.current?.focus();
    return () => {
      dialog.current?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  useEffect(() => {
    setAnalysis(null);
    setError("");
    const worker = new Worker(
      new URL("../lib/summary.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (event) => {
      if (event.data.error) setError(event.data.error);
      else setAnalysis(event.data as Analysis);
      worker.terminate();
    };
    worker.onerror = () => {
      setError("Анализът не се зареди. Затворете и отворете отново отчета.");
      worker.terminate();
    };
    worker.postMessage({ config, baseline, actual: state });
    return () => worker.terminate();
  }, [config, baseline, state]);
  const s = analysis?.summary;
  return (
    <dialog
      ref={dialog}
      className="simulation-summary"
      aria-labelledby="simulation-summary-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="print-only print-brand">
        <strong>
          factory<span>mind</span>
        </strong>
        <small>
          Отчет от симулация ·{" "}
          {new Date().toLocaleString(uiLocale(), {
            dateStyle: "long",
            timeStyle: "short",
          })}
        </small>
      </div>
      <header className="summary-header">
        <div>
          <span className="eyebrow">ОТЧЕТ ОТ СИМУЛАЦИЯ</span>
          <h2 id="simulation-summary-title">Анализ на завършената симулация</h2>
          <p>
            {number(state.seconds / 60, 1)} мин. · seed {config.seed}
          </p>
        </div>
        <button
          ref={close}
          className="icon-button"
          aria-label="Затвори анализа"
          onClick={onClose}
        >
          <X size={21} />
        </button>
      </header>
      {!analysis && !error && (
        <div className="summary-loading" role="status">
          <Activity className="spin" />
          <p>Изчисляваме сравнението с базовия сценарий…</p>
        </div>
      )}
      {error && <Note tone="error">{error}</Note>}
      {s && analysis && (
        <>
          <GoodVerdict delta={s.deltaGood} share={s.deltaPercent} />
          <div className="kpi-grid">
            <Kpi label="Годни изделия" value={number(s.good)} unit="бр." />
            <Kpi label="Брак" value={number(s.scrap)} unit="бр." />
            <Kpi label="Дял годни от завършените" value={percent(s.yield)} />
            <Kpi
              label="Засегнато време"
              value={number(s.affectedMinutes, 1)}
              unit="мин."
            />
          </div>
          <div className="table-wrap">
            <table className="compare-table">
              <thead>
                <tr>
                  <th>Показател</th>
                  <th>Базов сценарий</th>
                  <th>Тази симулация</th>
                  <th>Разлика</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Годни изделия</td>
                  <td>{number(analysis.base.good)}</td>
                  <td>{number(s.good)}</td>
                  <td>{number(s.deltaGood)}</td>
                </tr>
                <tr>
                  <td>Брак</td>
                  <td>{number(analysis.base.scrap)}</td>
                  <td>{number(s.scrap)}</td>
                  <td>{number(s.deltaScrap)}</td>
                </tr>
                <tr>
                  <td>Засегнато време · мин.</td>
                  <td>{number(analysis.base.affectedSeconds / 60, 1)}</td>
                  <td>{number(s.affectedMinutes, 1)}</td>
                  <td>{number(s.deltaDowntimeMinutes, 1)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="summary-observations">
            <h3>Какво се случи</h3>
            <p>
              Регистрирани откази: <strong>{s.failures}</strong>. Незавършени
              изделия в буферите и по лентите:{" "}
              <strong>{number(s.inventory)}</strong>.
            </p>
            <p>
              {s.deltaScrap > 0
                ? "Бракът е повече от базата. Сравнете и дела на годните изделия, защото произведеното количество може да е различно."
                : s.deltaScrap < 0
                  ? "Бракът е по-малко от базата. Това само по себе си не доказва по-добро качество при различен произведен обем."
                  : "Броят бракувани изделия съвпада с базовия сценарий."}
            </p>
            <p>
              {s.deltaDowntimeMinutes > 0
                ? "Засегнатото време е повече от базата. Проверете отказите и въведените инциденти."
                : s.deltaDowntimeMinutes < 0
                  ? "Засегнатото време е по-малко от базата."
                  : "Засегнатото време съвпада с базата."}
            </p>
            <p>
              {s.balanced
                ? "Материалният баланс е спазен."
                : "Материалният баланс е нарушен — резултатът изисква проверка."}{" "}
              {number(s.introduced)} = {number(s.good)} + {number(s.scrap)} +{" "}
              {number(s.inventory)}
            </p>
          </div>
          <p className="micro muted">
            В движение по лентите: {number(s.inTransit)} бр.
          </p>
          <h3>Престои по машини</h3>
          <div className="summary-machine-list">
            {s.ranked.map((m) => (
              <div key={m.id}>
                <span>{m.name}</span>
                <strong>{number(m.downMinutes, 1)} мин.</strong>
                <small>
                  {m.failures} <span>откази</span>
                </small>
              </div>
            ))}
          </div>
          <StopTimeline config={config} state={state} stops={stops} />
          <BaseMachinesNote configs={[config]} />
          <Note>
            Базата използва началните допускания на фабриката със същите период
            и seed, без ръчно добавените инциденти. Престоите по машини може да
            се застъпват и не се сумират като загубено време на линията.
            Най-дългият престой не доказва тесен участък. Това е хипотетично
            сравнение, не отчет за реално производство. Финансова печалба или
            загуба не се изчислява без въведени цени и разходи.
          </Note>
          <button
            type="button"
            className="button primary summary-pdf"
            onClick={printReport}
          >
            <FileDown size={15} /> Изтегли PDF отчет
          </button>
          <DownloadButton
            filename="factorymind-completed-simulation.json"
            label="Изтегли анализа"
            data={{
              config,
              state,
              baseline: analysis.base,
              analysis: s,
              assumptions: true,
            }}
          />
        </>
      )}
      <footer>
        <button className="button primary" onClick={onClose}>
          Към симулатора
        </button>
      </footer>
    </dialog>
  );
}

/** When each machine stood still during the run, as bars on a time axis. */
function StopTimeline({
  config,
  state,
  stops,
}: {
  config: SimConfig;
  state: SimState;
  stops: StopInterval[];
}) {
  const duration = Math.max(state.seconds, 1);
  const bars = stopBars(stops, state.seconds, duration);
  const marks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <section className="stop-timeline">
      <h3>Лента с престоите</h3>
      {bars.length ? (
        <>
          <div className="stop-timeline-rows">
            {config.machines.map((machine, index) => (
              <div key={machine.id} className="stop-timeline-row">
                <span>{machine.name}</span>
                <div className="stop-timeline-track">
                  {bars
                    .filter((bar) => bar.machine === index)
                    .map((bar, n) => (
                      <i
                        key={n}
                        className={bar.kind}
                        title={`${bar.kind === "breakdown" ? "Авария" : "Поддръжка"}: ${formatCountdown(bar.start)}–${formatCountdown(bar.start + bar.seconds)}`}
                        style={{
                          left: `${bar.left * 100}%`,
                          width: `${bar.width * 100}%`,
                          animationDelay: `${0.1 + n * 0.08}s`,
                        }}
                      />
                    ))}
                </div>
              </div>
            ))}
          </div>
          <div className="stop-timeline-axis" aria-hidden="true">
            {marks.map((mark) => (
              <small key={mark} style={{ left: `${mark * 100}%` }}>
                {formatCountdown(mark * duration)}
              </small>
            ))}
          </div>
          <p className="stop-timeline-legend">
            <span className="breakdown">Авария</span>
            <span className="maintenance">Поддръжка</span>
          </p>
        </>
      ) : (
        <p className="muted">Нито една машина не е спирала по време на симулацията.</p>
      )}
    </section>
  );
}
