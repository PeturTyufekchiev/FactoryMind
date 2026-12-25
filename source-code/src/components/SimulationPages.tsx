import { deviceStore } from "../lib/consent";
import { lowPowerActive } from "../lib/lite-motion";
import { expandInto, prefersReducedMotion, pulseConfirm } from "../lib/motion";
import { breakdownDemoName, demoFailureHypothesis, hasBreakdownDemo, makeBreakdownDemo } from "../domain/breakdown-demo";
import { fieldExample } from "../domain/field-examples";
import { FieldHint, examplePlaceholder } from "./FieldExample";
import { uiText } from "../i18n/translate";
import { plainMessage } from "../lib/server-messages";
import { Delta, GoodVerdict, SimulationSummary, Verdict } from "./SimulationSummary";
import { LiveComparisonSection } from "./LiveComparison";
import {
  BaselineReminder,
  CompanyBaselinePanel,
  MACHINE_FIELDS,
} from "./CompanyBaselinePanel";
import {
  useBaselineReminder,
  type CompanyBaseline,
} from "../lib/company-baseline";
import { formatCountdown } from "../domain/repair-progress";
import { unlock } from "../lib/achievements";
import { trackStops, type StopInterval } from "../domain/stop-timeline";
import { advanceToFailure, stateGuidance } from "../domain/simulation-guidance";
import { randomScenario } from "../domain/random-scenario";
import { ExperimentHistory } from "./ExperimentHistory";
import { MyScenarios } from "./MyScenarios";
import type { ScenarioWorkspace } from "../lib/scenario-library";
import { AdvancedOptimization } from "./AdvancedOptimization";
import { Disclosure } from "./Disclosure";
import { FactoryScene3D } from "./FactoryScene3D";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type CSSProperties,
} from "react";
import {
  Play,
  Pause,
  RotateCcw,
  AlertTriangle,
  Wrench,
  CheckCircle2,
  Save,
  GitCompareArrows,
  ArrowRight,
  Sparkles,
  Trash2,
  LockKeyhole,
  Download,
  Upload,
  X,
  Presentation,
  Minimize2,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  ENGINE_VERSION,
  inTransit,
  workInProgress,
  advanceSimulation,
  createSimulation,
  runSimulation,
  injectBreakdown,
  injectMaintenance,
  conservation,
  searchScenarios,
  validateConfig,
  type SimConfig,
  type SimState,
  type SearchOptions,
} from "../domain/simulation";
import { finance, type FinanceInput } from "../domain/finance";
import { FactoryLine, states } from "./FactoryLine";
import {
  Field,
  Numeric,
  Panel,
  Kpi,
  Note,
  Empty,
  inPercent,
  number,
  percent,
  DownloadButton,
  chartTheme as c,
  tooltipStyle,
} from "./ui";
import { PageHeading } from "./HistoricalPages";
import { SignalTower } from "./SignalTower";
import { can, supabase, type Role } from "../lib/auth";
import { useFactory } from "../lib/factory-context";

export interface SimProps {
  config: SimConfig;
  setConfig: (c: SimConfig) => void;
  /** Name of the scenario opened from Scenario Lab, if the simulator runs one. */
  scenarioName: string | null;
  openScenario: (c: SimConfig, name: string) => void;
  workspace: ScenarioWorkspace | null;
  onNavigate: (p: string) => void;
  role: Role | null;
  /** The active company's baseline; null for public demo factories. */
  companyBaseline: CompanyBaseline | null;
}
interface SavedScenario {
  id: string;
  name: string;
  config: SimConfig;
  created: string;
}
function readSaved(factoryId: string): SavedScenario[] {
  try {
    const list = JSON.parse(
      localStorage.getItem(
        factoryId === "heavy-clay"
          ? "factorymind.scenarios"
          : `factorymind.scenarios.${factoryId}`,
      ) ?? "[]",
    );
    if (!Array.isArray(list)) return [];
    return list
      .filter((item: SavedScenario) => {
        try {
          validateConfig(item.config);
          return (
            typeof item.id === "string" &&
            typeof item.name === "string" &&
            (item.config.factoryId === factoryId ||
              (factoryId === "heavy-clay" && !item.config.factoryId))
          );
        } catch {
          return false;
        }
      })
      .slice(0, 20);
  } catch {
    return [];
  }
}
const VIEW_KEY = "factorymind.simulator.view";

export function Simulator({
  config,
  setConfig,
  scenarioName,
  onNavigate,
  companyBaseline,
}: SimProps) {
  const factory = useFactory();
  const reminder = useBaselineReminder(companyBaseline);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const completionShown = useRef(false);
  const [failureOpen, setFailureOpen] = useState(false);
  const failureDialog = useRef<HTMLDialogElement>(null);
  const failureClose = useRef<HTMLButtonElement>(null);
  const [guidance, setGuidance] =
    useState<keyof typeof stateGuidance>("running");
  const [pauseOnFailure, setPauseOnFailure] = useState(true);
  const [failureNotice, setFailureNotice] = useState(false);
  /** How many times each machine had stopped when last looked at. */
  const seenFailures = useRef<number[]>([]);
  // The 2D/3D choice is the user's; presentation mode keeps it.
  const [view, setViewState] = useState(() =>
    deviceStore.getItem(VIEW_KEY) === "3d" ? "3d" : "2d",
  );
  const setView = (next: "2d" | "3d") => {
    setViewState(next);
    try {
      deviceStore.setItem(VIEW_KEY, next);
    } catch {
      /* the choice just won't be remembered */
    }
  };
  const [state, setState] = useState(() => createSimulation(config));
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(60);
  const [selected, setSelected] = useState(
    Math.min(2, config.machines.length - 1),
  );
  const [repair, setRepair] = useState(5);
  const [error, setError] = useState("");
  const [incidents, setIncidents] = useState<
    { time: number; machine: string; type: string; minutes: number }[]
  >([]);
  const fractional = useRef(0);
  const [stops, setStops] = useState<StopInterval[]>([]);
  // Presentation mode: the factory view fills the screen with the key numbers.
  const stage = useRef<HTMLDivElement>(null);
  const [presenting, setPresenting] = useState(false);
  useEffect(() => {
    const sync = () =>
      setPresenting(
        !!stage.current && document.fullscreenElement === stage.current,
      );
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  function present() {
    unlock("presenter");
    const element = stage.current;
    if (element?.requestFullscreen)
      void element.requestFullscreen().catch(() => setPresenting(true));
    else setPresenting(true);
  }
  function stopPresenting() {
    if (document.fullscreenElement) void document.exitFullscreen();
    setPresenting(false);
  }
  const observed = useRef<SimState | null>(null);
  useEffect(() => {
    const previous = observed.current;
    if (state.seconds === 0) setStops([]);
    else setStops((list) => trackStops(list, previous, state));
    observed.current = state;
  }, [state]);
  const previousConfig = useRef(config);
  useEffect(() => {
    if (previousConfig.current !== config) {
      previousConfig.current = config;
      setRunning(false);
      setState(createSimulation(config));
      setIncidents([]);
      seenFailures.current = [];
      setFailureNotice(false);
      setFailureOpen(false);
      fractional.current = 0;
    }
  }, [config]);
  useEffect(() => {
    if (!running) return;
    // Weak computers redraw five times a second instead of ten; same speed.
    const tick = lowPowerActive() ? 200 : 100;
    const timer = window.setInterval(() => {
      fractional.current += (speed * tick) / 1000;
      const step = Math.floor(fractional.current);
      fractional.current -= step;
      if (step)
        setState((current) =>
          pauseOnFailure
            ? advanceToFailure(config, current, step)
            : advanceSimulation(config, current, step),
        );
    }, tick);
    return () => clearInterval(timer);
  }, [running, speed, config, pauseOnFailure]);
  useEffect(() => {
    if (state.seconds >= Math.round(config.durationMinutes * 60))
      setRunning(false);
  }, [state.seconds, config.durationMinutes]);
  useEffect(() => {
    const failures = state.machines.map((m) => m.failures);
    const stopped = failures.findIndex(
      (count, i) => count > (seenFailures.current[i] ?? 0),
    );
    if (stopped >= 0) {
      if (pauseOnFailure) setRunning(false);
      setFailureNotice(true);
      setFailureOpen(true);
      unlock("first-breakdown");
      setSelected(stopped);
    }
    seenFailures.current = failures;
  }, [state, pauseOnFailure]);
  useEffect(() => {
    if (state.seconds === 0) {
      completionShown.current = false;
      setSummaryOpen(false);
    } else if (
      state.seconds >= Math.round(config.durationMinutes * 60) &&
      !completionShown.current
    ) {
      completionShown.current = true;
      setSummaryOpen(true);
      unlock("first-simulation");
      reminder.noteRun();
    }
  }, [state.seconds, config.durationMinutes]);
  const machine = config.machines[selected],
    runtime = state.machines[selected],
    status = states[runtime.state];
  function closeFailure() {
    setFailureOpen(false);
    setFailureNotice(false);
  }
  function reset() {
    setRunning(false);
    setState(createSimulation(config));
    setIncidents([]);
    seenFailures.current = [];
    setFailureNotice(false);
    setFailureOpen(false);
    fractional.current = 0;
    setError("");
  }
  function incident(type: "breakdown" | "maintenance") {
    try {
      if (state.seconds >= Math.round(config.durationMinutes * 60))
        throw Error(
          "Симулацията е завършена. Нулирайте, за да добавите нов инцидент.",
        );
      setState(
        type === "breakdown"
          ? injectBreakdown(state, selected, repair)
          : injectMaintenance(state, selected, repair),
      );
      setIncidents((list) => [
        ...list,
        {
          time: state.seconds,
          machine: machine.name,
          type: type === "breakdown" ? "Авария" : "Поддръжка",
          minutes: repair,
        },
      ]);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      {summaryOpen && (
        <SimulationSummary
          config={config}
          baseline={factory.baseline}
          state={state}
          stops={stops}
          onClose={() => setSummaryOpen(false)}
        />
      )}
      <PageHeading
        eyebrow="АНАЛИЗИРАЙТЕ ПОСЛЕДСТВИЯТА"
        title="Фабрика в движение"
        description="Променете условие. Наблюдавайте потока. Проследете всяка бройка."
        action={
          <span className="badge">
            <span className="small-dot" /> Хипотетичен модел
          </span>
        }
      />
      {JSON.stringify(config) !== JSON.stringify(factory.baseline) && (
        <div className="scenario-banner" role="status">
          <span>
            {scenarioName ? (
              <>
                Зареден сценарий: <strong>{scenarioName}</strong>
              </>
            ) : (
              "Симулаторът работи с променени стойности."
            )}
          </span>
          <button
            className="button subtle"
            disabled={running}
            onClick={() => setConfig(structuredClone(factory.baseline))}
          >
            <RotateCcw size={15} /> Върни базовите стойности
          </button>
        </div>
      )}
      <div className="layout-entry">
        {state.seconds >= Math.round(config.durationMinutes * 60) && (
          <button
            className="button primary"
            onClick={() => setSummaryOpen(true)}
          >
            Анализ на симулацията
          </button>
        )}
        <button
          className="button subtle"
          disabled={running || state.seconds > 0}
          onClick={() => setConfig(randomScenario(factory.baseline))}
        >
          <Sparkles size={16} /> Случайни начални стойности
        </button>
        <button
          className="button subtle"
          onClick={() =>
            onNavigate(
              `maintenance?machine=${encodeURIComponent(config.machines[selected].id)}`,
            )
          }
        >
          Дигитален паспорт на избраната машина
        </button>
        <button
          className="button subtle"
          onClick={() => onNavigate("settings")}
        >
          Настрой подредбата на линията <ArrowRight size={15} />
        </button>
        <span className="micro muted">
          Умерени отклонения около базата на фабриката; буферите и времето се
          запазват. Това не са измервания. След старт първо нулирайте.
        </span>
      </div>
      <div className="sim-command">
        <div className="clock">
          <span className={running ? "live-dot" : "small-dot"} />
          <span>
            {running
              ? "СИМУЛАЦИЯ В ХОД"
              : state.seconds >= config.durationMinutes * 60
                ? "ЗАВЪРШЕНА"
                : "ГОТОВНОСТ"}
          </span>
          <strong>
            {String(Math.floor(state.seconds / 60)).padStart(2, "0")}
            <em>:</em>
            {String(state.seconds % 60).padStart(2, "0")}
          </strong>
          <small>/ {config.durationMinutes} мин.</small>
        </div>
        <div className="button-group">
          <button
            type="button"
            role="switch"
            aria-checked={pauseOnFailure}
            className={`auto-pause ${pauseOnFailure ? "on" : ""}`}
            title="Симулацията спира сама при нова авария, за да я разгледате."
            onClick={() => setPauseOnFailure(!pauseOnFailure)}
          >
            <span className="auto-pause-track" aria-hidden="true">
              <span />
            </span>
            Пауза при авария
          </button>
          <select
            aria-label="Скорост на симулацията"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            {[1, 10, 60, 300].map((v) => (
              <option key={v} value={v}>
                {v}× скорост
              </option>
            ))}
          </select>
          <button
            className="button subtle"
            onClick={reset}
            aria-label="Нулирай симулацията"
          >
            <RotateCcw size={16} />
          </button>
          <button
            className="button primary swap-icon"
            disabled={state.seconds >= Math.round(config.durationMinutes * 60)}
            onClick={() => setRunning(!running)}
          >
            {running ? (
              <Pause key="pause" size={16} />
            ) : (
              <Play key="play" size={16} />
            )}{" "}
            {running ? "Пауза" : "Старт"}
          </button>
        </div>
      </div>
      {failureOpen && failureNotice && (
        <FailureDialog
          machineName={config.machines[selected].name}
          fromScenario={config.scenarioBreakdown?.machineId === config.machines[selected].id && state.seconds === config.scenarioBreakdown.atSecond}
          hypothesis={demoFailureHypothesis(config.machines[selected].id)}
          repairRemaining={runtime.repairRemaining}
          paused={pauseOnFailure}
          dialogRef={failureDialog}
          closeRef={failureClose}
          onClose={closeFailure}
          onResume={() => { closeFailure(); setRunning(true); }}
          onPassport={() => onNavigate(`maintenance?machine=${encodeURIComponent(config.machines[selected].id)}`)}
        />
      )}
      {reminder.due && (
        <BaselineReminder
          onOpenLab={() => onNavigate("scenarios")}
          onDismiss={reminder.putOff}
        />
      )}
      <div className="sim-progress">
        <span
          style={{
            width: `${(state.seconds / (config.durationMinutes * 60)) * 100}%`,
          }}
        />
      </div>
      <div
        ref={stage}
        className={`presentation-stage ${presenting ? "presenting" : ""}`}
        onKeyDown={(e) => {
          if (e.key === "Escape" && presenting) stopPresenting();
        }}
      >
      {presenting && (
        <div className="presentation-hud">
          <div className="presentation-title">
            <span className="eyebrow">FACTORYMIND · ХИПОТЕТИЧЕН МОДЕЛ</span>
            <strong>{factory.name}</strong>
            <small>{factory.lineName}</small>
          </div>
          <div className="presentation-numbers">
            <div>
              <span>Време</span>
              <strong>{formatCountdown(state.seconds)}</strong>
            </div>
            <div>
              <span>Годни изделия</span>
              <strong>{number(state.good)}</strong>
            </div>
            <div>
              <span>Брак</span>
              <strong>{number(state.scrap)}</strong>
            </div>
            <div>
              <span>Откази</span>
              <strong>
                {state.machines.reduce((sum, m) => sum + m.failures, 0)}
              </strong>
            </div>
          </div>
          <div className="presentation-actions">
            <button
              className="button primary swap-icon"
              disabled={state.seconds >= Math.round(config.durationMinutes * 60)}
              onClick={() => setRunning((value) => !value)}
            >
              {running ? (
                <Pause key="pause" size={16} />
              ) : (
                <Play key="play" size={16} />
              )}{" "}
              {running ? "Пауза" : "Старт"}
            </button>
            <button className="button subtle" onClick={stopPresenting}>
              <Minimize2 size={16} /> Изход
            </button>
          </div>
        </div>
      )}
      <Panel className="factory-panel">
        <div className="factory-panel-top">
          <span className="eyebrow">
            {factory.name.toUpperCase()} / {factory.lineName}
          </span>
          <span className="micro muted">
            Фиксирана стъпка 1 сек. · seed {config.seed}
          </span>
          {!presenting && (
            <button className="button subtle present-button" onClick={present}>
              <Presentation size={15} /> Презентация
            </button>
          )}
        </div>
        <div className="segmented" aria-label="Изглед на фабриката">
          <button
            aria-pressed={view === "2d"}
            className={view === "2d" ? "active" : ""}
            onClick={() => setView("2d")}
          >
            2D
          </button>
          <button
            aria-pressed={view === "3d"}
            className={view === "3d" ? "active" : ""}
            onClick={() => setView("3d")}
          >
            3D
          </button>
        </div>
        {view === "3d" ? (
          <FactoryScene3D
            config={config}
            state={state}
            selected={selected}
            onSelect={setSelected}
            animate={running}
          />
        ) : (
          <FactoryLine
            config={config}
            state={state}
            selected={selected}
            onSelect={(i) =>
              i === selected
                ? undefined
                : expandInto("machine-focus", () => setSelected(i))
            }
            animate={running}
          />
        )}
        <div className="factory-legend">
          {Object.entries(states).map(([key, value]) => (
            <button
              className="text-button"
              key={key}
              title={stateGuidance[key as keyof typeof stateGuidance].cause}
              onClick={() => setGuidance(key as keyof typeof stateGuidance)}
            >
              <i className="state-dot" style={{ "--state": value.color } as CSSProperties} />
              {value.label}
            </button>
          ))}
        </div>
        <Note>
          {stateGuidance[guidance].cause} {stateGuidance[guidance].action}
        </Note>
      </Panel>
      </div>
      <LiveComparisonSection
        // The same period and the same draws, as in the report; otherwise the lines cannot be compared.
        base={{
          ...factory.baseline,
          durationMinutes: config.durationMinutes,
          seed: config.seed,
        }}
        current={config}
        scenarioName={scenarioName}
        onOpenLab={() => onNavigate("scenarios")}
      />
      <div className="kpi-grid">
        <Kpi
          accent
          label="Добра продукция"
          value={number(state.good)}
          unit="бр."
        />
        <Kpi
          label="Незавършено производство"
          value={number(workInProgress(state))}
          unit="бр."
        />
        <Kpi label="Брак · симулиран" value={number(state.scrap)} unit="бр." />
        <Kpi
          label="Засегнато време"
          value={number(state.affectedSeconds / 60, 1)}
          unit="мин."
        >
          <span>Поне една спряна машина</span>
        </Kpi>
      </div>
      <div className="sim-detail-grid">
        <Panel
          title={machine.name}
          eyebrow={`МАШИНА ${String(selected + 1).padStart(2, "0")}`}
          action={
            <span className="badge">
              <span className="small-dot state-dot" style={{ "--state": status.color } as CSSProperties} />
              {status.label}
            </span>
          }
        >
          <div className="stat-row">
            <span>Капацитет · допускане</span>
            <strong>{number(machine.rate, 1)} бр./мин.</strong>
          </div>
          <div className="stat-row">
            <span>Обработени бройки</span>
            <strong>{number(runtime.processed)}</strong>
          </div>
          <div className="stat-row">
            <span>Откази</span>
            <strong>{runtime.failures}</strong>
          </div>
          <div className="stat-row">
            <span>Оставащ ремонт / поддръжка</span>
            <strong>
              {number(
                (runtime.repairRemaining + runtime.maintenanceRemaining) / 60,
                1,
              )}{" "}
              мин.
            </strong>
          </div>
          <Note>
            {stateGuidance[runtime.state].cause}{" "}
            {stateGuidance[runtime.state].action}
          </Note>
          <Field label="Продължителност на инцидента · мин.">
            <Numeric
              label="Продължителност на инцидента"
              value={repair}
              onChange={setRepair}
              min={0.1}
              max={1440}
              step={0.5}
            />
          </Field>
          <div className="button-group">
            <button
              className="button danger"
              onClick={() => incident("breakdown")}
            >
              <AlertTriangle size={15} /> Авария
            </button>
            <button
              className="button subtle"
              onClick={() => incident("maintenance")}
            >
              <Wrench size={15} /> Поддръжка
            </button>
          </div>
          {error && <Note tone="error">{error}</Note>}
        </Panel>
        <Panel
          title="Материален баланс"
          action={
            <span className={`badge ${conservation(state) ? "success" : "red"}`}>
              <CheckCircle2 size={13} />
              {conservation(state) ? "БАЛАНСЪТ Е СПАЗЕН" : "ГРЕШКА В БАЛАНСА"}
            </span>
          }
        >
          <div className="balance-equation">
            <div>
              <strong>{number(state.introduced)}</strong>
              <span>въведени</span>
            </div>
            <b>=</b>
            <div>
              <strong>{number(state.good)}</strong>
              <span>добри</span>
            </div>
            <b>+</b>
            <div>
              <strong>{number(state.scrap)}</strong>
              <span>брак</span>
            </div>
            <b>+</b>
            <div>
              <strong>{number(workInProgress(state))}</strong>
              <span>в буферите и по лентите</span>
            </div>
          </div>
          <p className="micro muted">
            В движение по лентите: {number(inTransit(state))} бр.
          </p>
          <div className="buffer-list">
            {state.buffers.map((value, i) => (
              <div key={i}>
                <span>
                  {config.machines[i].name} → {config.machines[i + 1].name}
                </span>
                <div>
                  <i
                    style={{
                      width: `${((value + (state.transit?.[i]?.inFlight ?? 0)) / config.machines[i].buffer) * 100}%`,
                    }}
                  />
                </div>
                <strong>
                  {value} + {state.transit?.[i]?.inFlight ?? 0} /{" "}
                  {config.machines[i].buffer}
                </strong>
              </div>
            ))}
          </div>
          <button
            className="text-button"
            onClick={() => onNavigate("scenarios")}
          >
            Промени капацитетите в Scenario Lab <ArrowRight size={15} />
          </button>
        </Panel>
      </div>
      <Panel
        title="Дневник на симулираните инциденти"
        action={
          <DownloadButton
            filename="factorymind-simulation.json"
            label="Експорт на резултата"
            data={{
              factory: { id: factory.id, sourceKind: factory.source.kind },
              config,
              state,
              incidents,
              assumptions: true,
            }}
          />
        }
      >
        {incidents.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Симулационна минута</th>
                  <th>Машина</th>
                  <th>Тип</th>
                  <th>Продължителност</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((r, i) => (
                  <tr key={i}>
                    <td>{number(r.time / 60, 2)}</td>
                    <td>{r.machine}</td>
                    <td>{r.type}</td>
                    <td>{r.minutes} мин.</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            Изберете машина и добавете инцидент. Историческите данни не се
            променят.
          </Empty>
        )}
      </Panel>
      <ExperimentHistory key={factory.id} config={config} state={state} />
      <Note>{factory.assumptions}</Note>
    </>
  );
}
/** What each aim of the search counts. */
const goals = {
  output: "good",
  downtime: "affectedSeconds",
  scrap: "scrap",
} as const;
export function ScenarioLab({
  companyBaseline,
  config,
  setConfig,
  scenarioName,
  openScenario,
  workspace,
  onNavigate,
  role,
}: SimProps) {
  const factory = useFactory();
  const storageKey =
    factory.id === "heavy-clay"
      ? "factorymind.scenarios"
      : `factorymind.scenarios.${factory.id}`;
  // Coming back to the lab continues the scenario it last sent to the
  // simulator. Values changed in the simulator itself are not picked up: then
  // the lab starts from the factory's own baseline.
  const [draft, setDraft] = useState<SimConfig>(() =>
    structuredClone(scenarioName ? config : factory.baseline),
  );
  const [shareWithTeam, setShareWithTeam] = useState(false);
  const [result, setResult] = useState<{
    base: SimState;
    alternative: SimState;
    config: SimConfig;
  } | null>(null);
  const comparisonRef = useRef<HTMLDivElement>(null);
  const rankingRef = useRef<HTMLDivElement>(null);
  const valuesRef = useRef<HTMLDivElement>(null);
  const [transportOpen, setTransportOpen] = useState(false);
  const [cloudRefresh, setCloudRefresh] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [name, setName] = useState(scenarioName ?? "Моят сценарий");
  // Every valid change goes to the simulator on its own, shortly after the
  // last keystroke, so the simulator always runs what the lab shows.
  const sent = useRef(`${JSON.stringify(draft)}\n${name}`);
  // App passes new callbacks on every render; keep the latest without
  // restarting the wait each time.
  const send = useRef({ openScenario, setConfig });
  send.current = { openScenario, setConfig };
  const latest = useRef({ draft, name, baseline: factory.baseline });
  latest.current = { draft, name, baseline: factory.baseline };
  const flush = useRef(() => {
    const { draft: d, name: n, baseline } = latest.current;
    const snapshot = `${JSON.stringify(d)}\n${n}`;
    if (snapshot === sent.current) return;
    try {
      validateConfig(d);
    } catch {
      return; // The form already shows what is wrong.
    }
    sent.current = snapshot;
    if (JSON.stringify(d) === JSON.stringify(baseline))
      send.current.setConfig(structuredClone(d));
    else send.current.openScenario(structuredClone(d), n.trim() || "Без име");
  });
  useEffect(() => {
    const timer = window.setTimeout(() => flush.current(), 400);
    return () => window.clearTimeout(timer);
  }, [draft, name]);
  // Leaving the lab right after a change still sends it.
  useEffect(() => () => flush.current(), []);
  const [saved, setSaved] = useState(() => readSaved(factory.id));
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState<
    | (ReturnType<typeof searchScenarios> & {
        goal: (typeof goals)[keyof typeof goals];
      })
    | null
  >(null);
  const [searchOptions, setSearchOptions] = useState<SearchOptions>({
    objective: "output",
    maxRateIncrease: 0.2,
    maxRepairReduction: 0.25,
    minGood: 0,
  });
  const reveal = (place: RefObject<HTMLDivElement | null>) =>
    requestAnimationFrame(() =>
      place.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      }),
    );
  useEffect(() => {
    if (result) reveal(comparisonRef);
  }, [result]);
  useEffect(() => {
    if (search) reveal(rankingRef);
  }, [search]);
  /** Values taken from a list further down the page: go back to them. */
  function load(config: SimConfig) {
    setDraft(structuredClone(config));
    setResult(null);
    setSearch(null);
    setError("");
    setMessage(
      "Стойностите са заредени. Натиснете „Сравни сценария“, за да видите разликата с базата.",
    );
    reveal(valuesRef);
  }
  function updateMachine(
    index: number,
    key: "rate" | "buffer" | "mtbfMinutes" | "repairMinutes",
    value: number,
  ) {
    setDraft((current) => ({
      ...current,
      machines: current.machines.map((m, i) =>
        i === index ? { ...m, [key]: value } : m,
      ),
    }));
    setResult(null);
    setSearch(null);
  }
  function updateTransport(
    index: number,
    key: "lengthMeters" | "speedMetersPerMinute",
    value: number,
  ) {
    setDraft((current) => ({
      ...current,
      machines: current.machines.map((m, i) =>
        i === index
          ? {
              ...m,
              transport: {
                lengthMeters: m.transport?.lengthMeters ?? 0,
                speedMetersPerMinute: m.transport?.speedMetersPerMinute ?? 30,
                ...m.transport,
                [key]: value,
                distanceMode: "manual",
              },
            }
          : m,
      ),
    }));
    setResult(null);
    setSearch(null);
  }
  function updateGlobal(
    key: "durationMinutes" | "scrapRate" | "seed",
    value: number,
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
    setResult(null);
    setSearch(null);
  }
  function compare() {
    try {
      validateConfig(draft);
      const base = runSimulation({
        ...structuredClone(factory.baseline),
        durationMinutes: draft.durationMinutes,
        seed: draft.seed,
      });
      const alternative = runSimulation(draft);
      setResult({ base, alternative, config: structuredClone(draft) });
      unlock("first-experiment");
      setError("");
      setMessage("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function apply() {
    try {
      validateConfig(draft);
      openScenario(structuredClone(draft), name.trim() || "Без име");
      onNavigate("simulator");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function importScenario(file: File) {
    setError("");
    setMessage("");
    try {
      const parsed = JSON.parse(await file.text()) as {
        name?: unknown;
        configuration?: unknown;
      };
      if (
        typeof parsed.name !== "string" ||
        !parsed.configuration ||
        typeof parsed.configuration !== "object"
      )
        throw Error("във файла няма име и настройки на сценарий.");
      const imported = parsed.configuration as SimConfig;
      validateConfig(imported);
      if (imported.factoryId !== factory.id)
        throw Error(
          "Файлът е за друга фабрика. Изберете съответния бизнес и опитайте отново.",
        );
      setDraft(structuredClone(imported));
      setName(parsed.name.slice(0, 120));
      setResult(null);
      setSearch(null);
      setMessage(
        "Готовият сценарий е зареден. Натиснете „Сравни сценария“, после „Запази личен сценарий“, за да запишете конфигурацията и резултата в базата.",
      );
    } catch (e) {
      setError(
        `Сценарият не е зареден: ${
          e instanceof SyntaxError || e instanceof TypeError
            ? "файлът е повреден или не е сценарий."
            : (e as Error).message
        }`,
      );
    }
  }
  async function save() {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      validateConfig(draft);
      if (!name.trim()) throw Error("Въведете име на сценария.");
      const comparison =
        result && JSON.stringify(result.config) === JSON.stringify(draft)
          ? {
              state: structuredClone(result.alternative),
              baseline: structuredClone(result.base),
              factoryId: factory.id,
              kind: "scenario-comparison",
              assumptions: true,
            }
          : null;
      if (supabase && can(role, "save")) {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();
        if (userError)
          throw Error(`Проверка на входа неуспешна: ${userError.message}`);
        if (!user)
          throw Error(
            "Няма активна сесия. Влезте отново и опитайте да запазите.",
          );
        const inserted = await supabase
          .from("simulation_scenarios")
          .insert({
            name: name.trim(),
            owner_id: user.id,
            configuration: draft,
            workspace_id: workspace?.id ?? null,
            shared: !!workspace && shareWithTeam,
          })
          .select("id")
          .single();
        if (inserted.error)
          throw Error(
            `Сценарият не е запазен: ${plainMessage(inserted.error.message)}`,
          );
        if (comparison) {
          const resultInsert = await supabase
            .from("simulation_results")
            .insert({
              scenario_id: inserted.data.id,
              result: comparison,
              engine_version: ENGINE_VERSION,
            });
          if (resultInsert.error) {
            await supabase
              .from("simulation_scenarios")
              .delete()
              .eq("id", inserted.data.id);
            throw Error(
              `Сценарият не е запазен, защото резултатът не се записа: ${plainMessage(resultInsert.error.message)}`,
            );
          }
        }
        setCloudRefresh((value) => value + 1);
        setMessage(
          comparison
            ? "Сценарият и сравнителният резултат са записани в Supabase под вашия профил."
            : "Конфигурацията е записана в Supabase. За да запишете и резултат, първо сравнете сценария и запазете отново.",
        );
      } else {
        const item: SavedScenario = {
          id: crypto.randomUUID(),
          name: name.trim(),
          config: structuredClone(draft),
          created: new Date().toISOString(),
        };
        const next = [item, ...saved].slice(0, 20);
        localStorage.setItem(storageKey, JSON.stringify(next));
        setSaved(next);
        setMessage("Сценарият е записан само в този браузър.");
        pulseConfirm();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function optimize() {
    try {
      setSearch({
        ...searchScenarios(draft, searchOptions),
        goal: goals[searchOptions.objective],
      });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const changed =
    result && JSON.stringify(result.config) !== JSON.stringify(draft);
  const comparisonRows = result
    ? [
        {
          label: "Добра продукция",
          a: result.base.good,
          b: result.alternative.good,
          unit: "бр.",
          higher: true,
        },
        {
          label: "Брак",
          a: result.base.scrap,
          b: result.alternative.scrap,
          unit: "бр.",
          higher: false,
        },
        {
          label: "Засегнато време",
          a: result.base.affectedSeconds / 60,
          b: result.alternative.affectedSeconds / 60,
          unit: "мин.",
          higher: false,
        },
        {
          label: "Качество · завършени бройки",
          a:
            (result.base.good / (result.base.good + result.base.scrap || 1)) *
            100,
          b:
            (result.alternative.good /
              (result.alternative.good + result.alternative.scrap || 1)) *
            100,
          unit: "%",
          higher: true,
        },
      ]
    : [];
  return (
    <>
      <PageHeading
        eyebrow="КАКВО БИ СТАНАЛО, АКО"
        title="Scenario Lab"
        description="Изследвайте решенията преди инвестицията. Еднакъв seed и еднакъв период за сравнение."
        action={
          <button
            className="button subtle"
            onClick={() => {
              setDraft(structuredClone(factory.baseline));
              setResult(null);
              setSearch(null);
              setError("");
            }}
          >
            <RotateCcw size={15} /> Базови допускания
          </button>
        }
      />
      {companyBaseline && (
        <CompanyBaselinePanel
          company={companyBaseline}
          baseline={factory.baseline}
          draft={draft}
        />
      )}
      {hasBreakdownDemo(factory.id) && <Panel title="Демонстрационен сценарий: авария">
        <p>Сравнете нормалната работа с авария на една станция. Готовият сценарий задава отказ на 1:00 и ремонт от 3 симулационни минути.</p>
        <div className="toolbar">
          <button className="button primary" onClick={() => { setDraft(makeBreakdownDemo(factory.baseline)); setName(breakdownDemoName); setResult(null); setSearch(null); setError(""); setMessage(""); }}>Зареди сценария с авария</button>
          {draft.scenarioBreakdown && <button className="button subtle" onClick={apply}>Отвори сценария в симулатора <ArrowRight size={15}/></button>}
        </div>
        {draft.scenarioBreakdown && <Note>Заредена авария за {draft.machines.find(machine => machine.id === draft.scenarioBreakdown?.machineId)?.name}, на {draft.scenarioBreakdown.atSecond} сек. от старта.</Note>}
      </Panel>}
      <div ref={valuesRef} className="scenario-values" />
      <Panel
        title="Параметри на експеримента"
        action={
          <span className="badge">Всички стойности са допускания</span>
        }
      >
        <div className="form-grid">
          <Field label="Планирано време · минути">
            <Numeric
              label="Планирано време"
              value={draft.durationMinutes}
              onChange={(v) => updateGlobal("durationMinutes", v)}
              min={1}
              max={1440}
            />
          </Field>
          <Field label="Брак · %">
            <Numeric
              label="Процент брак"
              value={inPercent(draft.scrapRate)}
              onChange={(v) => updateGlobal("scrapRate", v / 100)}
              max={100}
              step={0.1}
            />
          </Field>
          <Field label="Seed · повторяемост">
            <Numeric
              label="Seed"
              value={draft.seed}
              onChange={(v) => updateGlobal("seed", v)}
              max={4294967295}
            />
          </Field>
        </div>
        <div className="table-wrap">
          <table className="config-table">
            <thead>
              <tr>
                <th>Етап</th>
                <th>Капацитет · бр./мин.</th>
                <th>Буфер · бр.</th>
                <th>Среден интервал между откази · мин.</th>
                <th>Ремонт · мин.</th>
              </tr>
            </thead>
            <tbody>
              {draft.machines.map((m, i) => (
                <tr key={m.id}>
                  <td>
                    <span className="machine-number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {m.name}
                  </td>
                  {MACHINE_FIELDS.map(([key, name]) => (
                    <td key={key}>
                      {key === "buffer" && i === draft.machines.length - 1 ? (
                        <span className="muted">Изход на линията</span>
                      ) : (
                        <Numeric
                          label={`${m.name} · ${name}`}
                          value={m[key]}
                          onChange={(value) => updateMachine(i, key, value)}
                          min={key === "buffer" ? 1 : 0}
                          step={key === "repairMinutes" ? 0.5 : 1}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="toolbar config-actions">
          <button
            className="button subtle"
            onClick={() => {
              setDraft(randomScenario(factory.baseline));
              setResult(null);
              setSearch(null);
              setError("");
              setMessage(
                "Генерирани са случайни симулационни допускания, а не измерени данни.",
              );
            }}
          >
            <Sparkles size={16} /> Случайни начални стойности
          </button>
          <span className="micro muted">
            Интервал 0 изключва случайните откази. Буферите са крайни.
          </span>
          <div className="button-group">
            <button className="button subtle" onClick={apply}>
              <Play size={15} /> В симулатора
            </button>
            <button className="button primary" onClick={compare}>
              <GitCompareArrows size={16} /> Сравни сценария
            </button>
          </div>
        </div>
      </Panel>
      <Disclosure
        title="Транспорт в личния сценарий"
        open={transportOpen}
        onToggle={() => setTransportOpen((value) => !value)}
      >
        <p className="micro muted">
          Променете разстояние или скорост и сравнете с базата. Това не променя
          запазената фирмена подредба. Общият капацитет на лентата е буферът
          след машината.
        </p>
        {draft.machines.slice(0, -1).map((m, i) => (
          <div key={m.id} className="transport-link-editor">
            <strong>
              {m.name} → {draft.machines[i + 1].name}
            </strong>
            <div className="form-grid two">
              <Field label="Дължина на лентата · м">
                <Numeric
                  label={`Сценарий · дължина на лента ${i + 1}`}
                  value={m.transport?.lengthMeters ?? 0}
                  min={0}
                  max={1000}
                  step={0.1}
                  onChange={(v) => updateTransport(i, "lengthMeters", v)}
                />
              </Field>
              <Field label="Скорост на лентата · м/мин.">
                <Numeric
                  label={`Сценарий · скорост на лента ${i + 1}`}
                  value={m.transport?.speedMetersPerMinute ?? 30}
                  min={1}
                  max={600}
                  onChange={(v) =>
                    updateTransport(i, "speedMetersPerMinute", v)
                  }
                />
              </Field>
            </div>
          </div>
        ))}
      </Disclosure>
      {error && <Note tone="error">{error}</Note>}
      {message && <Note>{message}</Note>}
      {result && !changed && (
        <div
          ref={comparisonRef}
          id="scenario-comparison"
          className="scenario-comparison-result"
        >
          <Panel
            title="Базов срещу алтернативен сценарий"
            action={
              <DownloadButton
                filename="factorymind-comparison.json"
                label="Експорт"
                data={result}
              />
            }
          >
            <GoodVerdict
              delta={result.alternative.good - result.base.good}
              share={
                result.base.good
                  ? result.alternative.good / result.base.good - 1
                  : null
              }
            />
            <div className="table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Показател</th>
                    <th>Базов модел</th>
                    <th>Вашият сценарий</th>
                    <th>Промяна</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((r) => (
                    <tr key={r.label}>
                      <td>{r.label}</td>
                      <td>
                        {number(r.a, 2)} {r.unit}
                      </td>
                      <td>
                        {number(r.b, 2)} {r.unit}
                      </td>
                      <td>
                        <Delta
                          value={r.b - r.a}
                          higher={r.higher}
                          unit={r.unit === "%" ? "пр.п." : r.unit}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={result.base.history.map((r, i) => ({
                    minute: r.minute,
                    base: r.good,
                    alternative: result.alternative.history[i]?.good,
                  }))}
                >
                  <CartesianGrid stroke={c.grid} vertical={false} />
                  <XAxis
                    dataKey="minute"
                    unit={uiText(" мин.")}
                    tick={{ fill: c.text, fontSize: 11 }}
                  />
                  <YAxis tick={{ fill: c.text, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    isAnimationActive={false}
                    name="Базов"
                    dataKey="base"
                    stroke={c.text}
                    fill="transparent"
                    strokeDasharray="4 4"
                  />
                  <Area
                    isAnimationActive={false}
                    name="Алтернативен"
                    dataKey="alternative"
                    stroke={c.cyan}
                    fill={c.cyan}
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <Note>
              Базата използва началните хипотетични параметри със същите период
              и seed. Това е моделно сравнение; резултатът не е прогноза за
              действителната фабрика.
            </Note>
          </Panel>
        </div>
      )}
      <div className="two-columns">
        <Panel title="Запазете експеримента">
          <Field label="Име на сценария">
            <input
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <p className="micro muted">
            Записва се конфигурацията на хипотетичната симулация. Историческите
            CSV измервания се свалят отделно по-долу.
          </p>
          <div className="button-group">
            <button className="button subtle" onClick={save} disabled={busy}>
              <Save size={15} />
              {busy
                ? "Записване…"
                : role
                  ? "Запази личен сценарий"
                  : "Запази локално"}
            </button>
            {factory.id === "heavy-clay" && (
              <label className="button subtle file-button">
                <Upload size={15} />
                Импортирай готовия JSON
                <input
                  aria-label="Импортирай сценарий JSON"
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void importScenario(file);
                  }}
                />
              </label>
            )}
          </div>
          {supabase && role && workspace && (
            <label className="micro scenario-share">
              <input
                type="checkbox"
                checked={shareWithTeam}
                onChange={(e) => setShareWithTeam(e.target.checked)}
              />{" "}
              Сподели с екипа на фабриката
            </label>
          )}
          <p className="micro muted">
            {role
              ? "След сравнение записът включва конфигурация и резултат в Supabase под вашия профил."
              : "Без вход: до 20 сценария само в този браузър."}
          </p>
          {factory.id === "heavy-clay" ? (
            <>
              <div className="source-data-download">
                <strong>Истински данни от Heavy Clay Manufacturing Line</strong>
                <p>
                  Оригиналните четири CSV файла и README за източника. Това са
                  исторически измервания за анализ, а не настройки на
                  симулатора.
                </p>
                <a
                  className="button subtle"
                  href="/data/archives/HeavyClay-Original-Measured-Data.zip"
                  download
                >
                  <Download size={15} />
                  Изтегли оригиналните данни · ZIP
                </a>
              </div>
              <div className="source-data-download">
                <strong>Готов хипотетичен Heavy Clay сценарий</strong>
                <p>
                  Импортирай JSON, сравни го и запази — конфигурацията и
                  сравнителният резултат ще се запишат с текущия профил и RLS.
                </p>
                <a
                  className="button subtle"
                  href="/data/scenarios/HeavyClay-demo-simulation.json"
                  download
                >
                  <Download size={15} />
                  Изтегли готовия сценарий · JSON
                </a>
              </div>
            </>
          ) : factory.id === "lumos-led" ? (
            <div className="source-data-download">
              <strong>Синтетични демо данни · Lumos Auto</strong>
              <p>
                Примерните CSV записи са генерирани за демонстрация; не са
                измервания на Lumos Auto или Bosch.
              </p>
              <a
                className="button subtle"
                href="/data/archives/LumosAuto-Synthetic-Demo-Data.zip"
                download
              >
                <Download size={15} />
                Изтегли демо данните · ZIP
              </a>
            </div>
          ) : factory.id === "verde-pack" ? (
            <div className="source-data-download">
              <strong>Синтетични демо данни · VerdePack</strong>
              <p>
                Примерните CSV записи са генерирани за демонстрация; не са
                измервания на VerdePack или Bosch.
              </p>
              <a
                className="button subtle"
                href="/data/archives/VerdePack-Synthetic-Demo-Data.zip"
                download
              >
                <Download size={15} />
                Изтегли демо данните · ZIP
              </a>
            </div>
          ) : null}
          <MyScenarios
            cloud={!!supabase && !!role}
            workspace={workspace}
            browserItems={saved}
            refreshKey={cloudRefresh}
            onDeleteBrowserItem={(id) => {
              const next = saved.filter((v) => v.id !== id);
              localStorage.setItem(storageKey, JSON.stringify(next));
              setSaved(next);
            }}
            onLoad={(c, scenarioName) => {
              load(c);
              setName(scenarioName);
            }}
          />
        </Panel>
        <Panel
          title="Ограничено търсене на подобрения"
          action={<Sparkles size={18} className="cyan-text" />}
        >
          <div className="form-grid two">
            <Field label="Цел">
              <select
                value={searchOptions.objective}
                onChange={(e) =>
                  setSearchOptions({
                    ...searchOptions,
                    objective: e.target.value as SearchOptions["objective"],
                  })
                }
              >
                <option value="output">Повече добра продукция</option>
                <option value="downtime">По-малко засегнато време</option>
                <option value="scrap">По-малко брак</option>
              </select>
            </Field>
            <Field label="Минимум добра продукция">
              <Numeric
                label="Минимум добра продукция"
                value={searchOptions.minGood}
                onChange={(v) =>
                  setSearchOptions({ ...searchOptions, minGood: v })
                }
              />
            </Field>
            <Field label="Допустимо увеличение на капацитет · %">
              <Numeric
                value={inPercent(searchOptions.maxRateIncrease)}
                onChange={(v) =>
                  setSearchOptions({
                    ...searchOptions,
                    maxRateIncrease: v / 100,
                  })
                }
                max={100}
              />
            </Field>
            <Field label="Допустимо съкращаване на ремонт · %">
              <Numeric
                value={inPercent(searchOptions.maxRepairReduction)}
                onChange={(v) =>
                  setSearchOptions({
                    ...searchOptions,
                    maxRepairReduction: v / 100,
                  })
                }
                max={100}
              />
            </Field>
          </div>
          <button className="button subtle" onClick={optimize}>
            <Sparkles size={15} /> Оцени {1 + draft.machines.length * 2}{" "}
            варианта
          </button>
          <p className="micro muted">
            Базата плюс една промяна на машина. Без твърдение за глобален
            оптимум.
          </p>
        </Panel>
      </div>
      {search && (
        <div ref={rankingRef} className="scenario-comparison-result">
          <Panel
            title={`Класация · ${search.ranked.length} допустими от ${search.evaluated}`}
          >
            <div className="table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Вариант</th>
                    <th>Добри бройки</th>
                    <th>Брак</th>
                    <th>Засегнати минути</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {search.ranked.map((r, i) => (
                    <tr
                      key={r.name}
                      className={
                        i === 0 && r.result[search.goal] !== search.baseline[search.goal]
                          ? "best"
                          : undefined
                      }
                    >
                      <td>
                        <strong>
                          {i + 1}. {r.name}
                        </strong>
                        <small className="block muted">{r.reason}</small>
                      </td>
                      <td>
                        {number(r.result.good)}{" "}
                        <Delta
                          value={r.result.good - search.baseline.good}
                          higher={true}
                        />
                      </td>
                      <td>
                        {number(r.result.scrap)}{" "}
                        <Delta
                          value={r.result.scrap - search.baseline.scrap}
                          higher={false}
                        />
                      </td>
                      <td>
                        {number(r.result.affectedSeconds / 60, 1)}{" "}
                        <Delta
                          value={
                            (r.result.affectedSeconds -
                              search.baseline.affectedSeconds) /
                            60
                          }
                          higher={false}
                        />
                      </td>
                      <td>
                        <button
                          className="button subtle small"
                          onClick={() => load(r.config)}
                        >
                          Зареди
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!search.ranked.length && (
              <Empty>
                Няма изпробван вариант, който покрива минималната продукция.
                Променете ограниченията.
              </Empty>
            )}
          </Panel>
        </div>
      )}
      <AdvancedOptimization
        config={draft}
        onLoad={load}
      />
    </>
  );
}
export function FinancePage({ config, role }: SimProps) {
  const factory = useFactory();
  const [input, setInput] = useState<FinanceInput>({
    marginPerUnit: NaN,
    fixedCostPerHour: NaN,
    variableCostPerUnit: NaN,
    investment: NaN,
    hoursPerMonth: NaN,
    months: NaN,
  });
  // Kept between keystrokes: the prices do not change the two runs.
  const base = useMemo(
      () =>
        runSimulation({
          ...factory.baseline,
          durationMinutes: config.durationMinutes,
          seed: config.seed,
        }),
      [factory.baseline, config.durationMinutes, config.seed],
    ),
    alt = useMemo(() => runSimulation(config), [config]);
  if (!can(role, "finance"))
    return (
      <>
        <PageHeading
          eyebrow="АДМИНИСТРАТОРСКИ ДОСТЪП"
          title="Финансов анализ"
          description="Преведете симулационните резултати в оценка на разходите и ползите."
        />
        <Panel>
          <div className="locked">
            <LockKeyhole size={32} />
            <h2>Необходим е администраторски профил</h2>
            <p>
              Финансовите параметри се защитават с RLS.{" "}
              {supabase
                ? "Влезте с профил с необходимата роля."
                : "Supabase още не е конфигуриран. Интеграцията и миграциите са подготвени."}
            </p>
          </div>
        </Panel>
      </>
    );
  let result: ReturnType<typeof finance> | null = null,
    error = "";
  try {
    result = finance(
      input,
      {
        good: base.good,
        minutes: base.seconds / 60,
        affectedMinutes: base.affectedSeconds / 60,
        total: base.good + base.scrap,
      },
      {
        good: alt.good,
        minutes: alt.seconds / 60,
        affectedMinutes: alt.affectedSeconds / 60,
        total: alt.good + alt.scrap,
      },
    );
  } catch (e) {
    error = (e as Error).message;
  }
  const labels: Record<keyof FinanceInput, string> = {
    marginPerUnit: "Принос след променливи разходи · €/добра бр.",
    fixedCostPerHour: "Постоянен разход · €/час",
    variableCostPerUnit: "Променлив разход · €/произведена бр.",
    investment: "Инвестиция · €",
    hoursPerMonth: "Планирани работни часове/месец",
    months: "Период на оценката · месеци",
  };
  return (
    <>
      <PageHeading
        eyebrow="ИКОНОМИЧЕСКИ ДОПУСКАНИЯ"
        title="Финансов анализ"
        description="Оценка за текущия сценарий спрямо базовия модел. Всички цени се въвеждат от вас."
      />
      <Panel title="Вашите допускания">
        <Note>
          Примерните стойности показват как се попълва формата. Те не са реални
          цени и не се използват в изчисленията, докато не въведете свои данни.
        </Note>
        <div className="form-grid">
          {(Object.keys(labels) as (keyof FinanceInput)[]).map((key) => (
            <Field label={labels[key]} key={key}>
              <Numeric
                label={labels[key]}
                value={input[key]}
                placeholder={examplePlaceholder(fieldExample(labels[key]))}
                describedBy={`finance-example-${key}`}
                onChange={(value) => setInput({ ...input, [key]: value })}
                step={0.01}
              />
              <FieldHint
                id={`finance-example-${key}`}
                example={fieldExample(labels[key])}
              />
            </Field>
          ))}
        </div>
      </Panel>
      {result ? (
        <>
          <Panel>
            {result.paybackMonths !== null ? (
              <Verdict
                way={result.paybackMonths <= input.months ? 1 : -1}
                title={
                  result.paybackMonths <= input.months
                    ? "Инвестицията се изплаща"
                    : "Инвестицията не се изплаща за този период"
                }
              >
                {`След ${number(result.paybackMonths, 1)} мес.`}{" "}
                <small>{`при период от ${number(input.months, 1)} мес.`}</small>
              </Verdict>
            ) : result.monthlySavings ? (
              <Verdict
                way={result.monthlySavings}
                title={
                  result.monthlySavings > 0
                    ? "Полза без инвестиция"
                    : "Промяната носи загуба"
                }
              >
                {number(result.monthlySavings, 2)} € <small>на месец</small>
              </Verdict>
            ) : (
              <Verdict way={0} title="Без разлика спрямо базата">
                <small>
                  Отворете подобрен сценарий в симулатора, за да видите ползата
                  от него.
                </small>
              </Verdict>
            )}
          </Panel>
          <div className="kpi-grid">
            <Kpi
              label="Месечна полза"
              value={number(result.monthlySavings, 2)}
              unit="€"
            />
            <Kpi
              label="Нетна полза за периода"
              value={number(result.netBenefit, 2)}
              unit="€"
            />
            <Kpi label="ROI за периода" value={percent(result.roi, 1)} />
            <Kpi
              label="Срок на откупуване"
              value={number(result.paybackMonths, 1)}
              unit="мес."
            />
          </div>
          <Panel title="Разходи и възможности">
            <div className="stat-row">
              <span>Разход за добра бройка · алтернативен модел</span>
              <strong>{number(result.costPerGood, 3)} €</strong>
            </div>
            <div className="stat-row">
              <span>Възможностна загуба при засегнато време · базов модел</span>
              <strong>{number(result.downtimeOpportunity, 2)} €</strong>
            </div>
            <Note>
              Оценката на загубата е условна възможност, не счетоводно измерен
              разход. Не се добавя повторно към потенциалната полза. Валутата е
              евро; данни за цени от фабриката липсват.
            </Note>
            <DownloadButton
              filename="factorymind-finance.json"
              data={{ input, result, config, assumptions: true }}
            />
          </Panel>
        </>
      ) : (
        <Note>{error} Попълнете всички шест полета.</Note>
      )}
    </>
  );
}

function FailureDialog({machineName,fromScenario,hypothesis,repairRemaining,paused,dialogRef,closeRef,onClose,onResume,onPassport}:{machineName:string;fromScenario:boolean;hypothesis:string;repairRemaining:number;paused:boolean;dialogRef:React.RefObject<HTMLDialogElement|null>;closeRef:React.RefObject<HTMLButtonElement|null>;onClose:()=>void;onResume:()=>void;onPassport:()=>void}) {
  useLayoutEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    closeRef.current?.focus();
    return () => { dialog.close(); if (opener?.isConnected) opener.focus(); };
  }, [dialogRef, closeRef]);
  return <dialog ref={dialogRef} className="simulation-summary failure-summary" aria-labelledby="failure-summary-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="summary-header"><SignalTower state="red" /><div><span className="eyebrow">ХИПОТЕТИЧНО СЪБИТИЕ</span><h2 id="failure-summary-title">Авария: {machineName}</h2><p>{paused ? "Симулацията е на пауза." : "Симулацията продължава."}</p></div><button ref={closeRef} className="icon-button" aria-label="Затвори известието за авария" onClick={onClose}><X size={21}/></button></header>
    <div className="summary-observations"><h3>Какво се случи</h3><p>Моделът регистрира авариен престой. Оставащо време за ремонт: <strong>{number(repairRemaining / 60, 1)} мин.</strong></p><p>{fromScenario ? <><strong>Възможна причина в демонстрацията: </strong>{hypothesis} Това е хипотеза, заложена в сценария.</> : stateGuidance.breakdown.cause}</p><p>{stateGuidance.breakdown.action}</p><Note tone="warning">Това е резултат от хипотетичен модел, не сигнал от реално оборудване. Проверете машината и потвърдете реалните действия с квалифициран техник.</Note></div>
    <footer><button className="button subtle" onClick={onPassport}>Паспорт и сервизна история</button><button className="button primary" onClick={onResume} disabled={!paused}>{paused ? "Продължи симулацията" : "Симулацията продължава"}</button></footer>
  </dialog>;
}
