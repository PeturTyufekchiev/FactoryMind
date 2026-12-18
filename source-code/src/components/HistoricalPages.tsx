import type { CSSProperties } from "react";
import { pulseConfirm } from "../lib/motion";
import { archiveCsv } from "../domain/dataset-archive";
import { DataGuide } from "./DataGuide";
import { DatasetActivation } from "./DatasetActivation";
import type { Business } from "../lib/businesses";
import { builtinFactories, type FactoryProfile } from "../domain/factories";
import { HistoricalReplay } from "./HistoricalReplay";
import { FactoryPulse } from "./FactoryPulse";
import { WeeklySummary } from "./WeeklySummary";
import { equipmentMode } from "../domain/equipment";
import type { BusinessFiles, FileSlot } from "../domain/onboarding";
import { useMemo, useState, type ChangeEvent } from "react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  ComposedChart,
  Line,
} from "recharts";
import {
  Factory,
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  UploadCloud,
  FileSpreadsheet,
  Check,
  AlertTriangle,
  ExternalLink,
  Search,
  FileDown,
  Database,
  Layers3,
} from "lucide-react";
import { metrics, diagnostics, pareto } from "../domain/analytics";
import {
  parseOee,
  parseDowntime,
  type Shift,
  type Downtime,
  type Historical,
  type Period,
  type Parsed,
  type QualityReport,
} from "../domain/data";
import {
  Kpi,
  Panel,
  Note,
  Empty,
  number,
  percent,
  chartTheme as c,
  tooltipStyle,
  download,
  DownloadButton,
} from "./ui";
import { FactoryLine } from "./FactoryLine";
import { createSimulation } from "../domain/simulation";
import { can, supabase, type Role } from "../lib/auth";
import { useFactory } from "../lib/factory-context";

const monthDate = (value: string) =>
  new Intl.DateTimeFormat("bg-BG", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(value + "T00:00:00Z"));
const axis = {
  tick: { fill: c.text, fontSize: 11 },
  axisLine: false,
  tickLine: false,
};
export interface HistoricalProps {
  shifts: Shift[];
  stops: Downtime[];
  all: Historical;
  period: Period;
  onNavigate: (page: string) => void;
}
export function TrendChart({
  shifts,
  height = 264,
}: {
  shifts: Shift[];
  height?: number;
}) {
  const data = shifts.map((row) => ({
    date: row.date,
    oee: row.oee * 100,
    availability: row.availability * 100,
    quality: row.quality * 100,
  }));
  if (!data.length) return <Empty>Няма смени за избрания период.</Empty>;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 12, right: 12, left: -22, bottom: 4 }}
        >
          <defs>
            <linearGradient id="oeeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c.cyan} stopOpacity={0.23} />
              <stop offset="1" stopColor={c.cyan} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke={c.grid}
            strokeDasharray="3 6"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tickFormatter={monthDate}
            minTickGap={50}
            {...axis}
          />
          <YAxis unit="%" {...axis} />
          <Tooltip
            contentStyle={tooltipStyle}
            cursor={{ stroke: c.cyan, strokeDasharray: "4 4", strokeOpacity: 0.6 }}
            labelFormatter={(v) => monthDate(String(v))}
            formatter={(value) => [
              `${number(Number(value), 2)}%`,
              "Записан OEE",
            ]}
          />
          <Area
            isAnimationActive={false}
            type="monotone"
            dataKey="oee"
            stroke={c.cyan}
            strokeWidth={2}
            fill="url(#oeeFill)"
            activeDot={{ r: 5, stroke: "#0b1120", strokeWidth: 3 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
function Factor({
  label,
  value,
  color,
  description,
}: {
  label: string;
  value: number | null;
  color: string;
  description: string;
}) {
  const circumference = 2 * Math.PI * 26;
  return (
    <div className="factor">
      <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
        <circle
          cx="34"
          cy="34"
          r="26"
          fill="none"
          stroke="var(--border)"
          strokeWidth="4"
        />
        <circle
          cx="34"
          cy="34"
          r="26"
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${circumference * Math.min(value ?? 0, 1)} ${circumference}`}
          transform="rotate(-90 34 34)"
        />
        <circle cx="34" cy="34" r="3" fill={color} />
      </svg>
      <div>
        <div className="factor-top">
          <span>{label}</span>
          <strong>{percent(value)}</strong>
        </div>
        <small>{description}</small>
        {value !== null && value > 1 && (
          <small className="warning-text">Над 100% — оригинална стойност</small>
        )}
      </div>
    </div>
  );
}
export function Overview({
  shifts,
  stops,
  all,
  period,
  onNavigate,
}: HistoricalProps) {
  const factory = useFactory();
  const m = metrics(shifts),
    before = metrics(all.before.shifts.data),
    after = metrics(all.after.shifts.data);
  const d = diagnostics(stops);
  const delta =
    before.meanOee !== null && after.meanOee !== null
      ? (after.meanOee - before.meanOee) * 100
      : null;
  const top = d.locations[0];
  const [selected, setSelected] = useState(2);
  const preview = useMemo(() => createSimulation(factory.baseline), [factory]);
  return (
    <>
      <div className="intro overview-hero">
        <div>
          <div className="eyebrow">
            <span className="live-dot" /> ИНДУСТРИАЛНА АНАЛИТИКА
          </div>
          <h1>
            Поглед върху производството<span>.</span>
          </h1>
          <p>
            Разберете загубите. Проверете възможностите. Вземете информирано
            решение.
          </p>
        </div>
        <div className="source-tag">
          <ShieldCheck size={17} />
          <div>
            {factory.source.kind === "measured"
              ? "Реални данни"
              : factory.source.kind === "synthetic"
                ? "Демо данни"
                : "Потребителски данни"}
            <small>
              {factory.name} · {factory.product}
            </small>
          </div>
        </div>
        <div
          className="hero-process"
          aria-label="Конфигурация на избраната фабрика"
        >
          <div className="hero-process-core">
            <Factory size={40} />
            <span>FACTORY OS</span>
          </div>
          <div className="hero-process-caption">
            <span>АКТИВНА КОНФИГУРАЦИЯ</span>
            <strong>{factory.name}</strong>
            <small>
              {factory.baseline.machines.length} станции · {factory.product}
            </small>
          </div>
          <div className="hero-process-track" aria-hidden="true">
            {factory.baseline.machines.slice(0, 8).map((machine, i) => (
              <span
                key={machine.id}
                title={machine.name}
                style={{ "--i": i } as CSSProperties}
              >
                <i />
                <b>{String(i + 1).padStart(2, "0")}</b>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="overview-section-label">
        <span>01 / ПРОИЗВОДСТВО В ЧИСЛА</span>
        <span>ИЗБРАНИЯТ ПЕРИОД · ИЗЧИСЛЕНИ ДАННИ</span>
      </div>
      <div className="kpi-grid">
        <Kpi
          accent
          label="Обща ефективност · OEE"
          value={percent(m.meanOee)}
          delta={delta === null ? undefined : `${number(delta, 2)} пр.п.`}
        >
          <span>сравнение на пълните периоди</span>
        </Kpi>
        <Kpi label="Добра продукция" value={number(m.good)} unit="бр.">
          <span>{number(m.goodPerHour, 1)} бр. / планиран час</span>
        </Kpi>
        <Kpi
          label="Непланиран престой"
          value={number(m.unplannedStops / 3600, 1)}
          unit="ч"
        >
          <span>{number(m.unplannedPerHour, 2)} мин. / планиран час</span>
        </Kpi>
        <Kpi label="Качество на продукцията" value={percent(m.quality)}>
          <span>{number(m.scrap)} бракувани бройки</span>
        </Kpi>
      </div>
      <FactoryPulse shifts={shifts} />
      <WeeklySummary shifts={shifts} stops={stops} />
      <div className="overview-main">
        <Panel
          title="Ритъмът на производството"
          eyebrow="OEE ПО СМЕНИ"
          action={
            <span className="chart-legend">
              <i /> {factory.datasets[period].label}
            </span>
          }
        >
          <TrendChart shifts={shifts} />
          <div className="chart-footer">
            <span>{shifts.length} смени · аритметичен среден OEE</span>
            <button
              className="text-button"
              onClick={() => onNavigate("analytics")}
            >
              Подробен анализ <ArrowUpRight size={15} />
            </button>
          </div>
        </Panel>
        <Panel title="Зад показателите" eyebrow="ОТНОШЕНИЯ НА СУМИ">
          <Factor
            label="Наличност"
            value={m.availability}
            color={c.cyan}
            description="Работно / планирано време"
          />
          <Factor
            label="Производителност"
            value={m.performance}
            color={c.cyan}
            description="Общо / идеално количество*"
          />
          <Factor
            label="Качество"
            value={m.quality}
            color={c.cyan}
            description="Добри / общо бройки"
          />
          <p className="micro muted factor-note">
            {factory.id === "heavy-clay"
              ? "* Единицата на идеалното количество е неясна в README."
              : "* Идеалното количество е допускане на демонстрационния генератор."}{" "}
            <button
              className="inline-link"
              onClick={() => onNavigate("methodology")}
            >
              Методология ↗
            </button>
          </p>
        </Panel>
      </div>
      <div className="overview-bottom">
        <Panel
          title="Производствената линия"
          eyebrow="ОПРОСТЕН СИМУЛАЦИОНЕН МОДЕЛ"
          action={
            <button
              className="text-button"
              onClick={() => onNavigate("simulator")}
            >
              Отвори симулатора <ArrowRight size={16} />
            </button>
          }
        >
          <FactoryLine
            compact
            config={factory.baseline}
            state={preview}
            selected={selected}
            onSelect={setSelected}
          />
          <div className="chart-footer">
            <span>
              <span className="small-dot cyan" />{" "}
              {factory.baseline.machines.length} етапа · {factory.product} ·
              хипотетични капацитети
            </span>
            <span>Изберете машина за преглед</span>
          </div>
        </Panel>
        <Panel title="Фокус за подобрение" eyebrow="ОБЯСНИМА ДИАГНОСТИКА">
          <div className="insight-icon">
            <Search size={21} />
          </div>
          <h3>{top ? locationLabel(top.name) : "Няма данни за престой"}</h3>
          <p className="muted">
            {top ? (
              <>
                Води по сбор на непланиран престой:{" "}
                <strong>{number(top.minutes, 1)} мин.</strong> в {top.count}{" "}
                събития.
              </>
            ) : (
              "Изберете период с налични събития."
            )}
          </p>
          <div className="insight-bar">
            <span style={{ width: `${(top?.share ?? 0) * 100}%` }} />
          </div>
          <p className="micro muted">
            Приоритет за преглед на причините. Капацитетно тясно място не е
            установено.
          </p>
          <button
            className="button subtle full"
            onClick={() => onNavigate("diagnostics")}
          >
            Разгледай причините <ArrowRight size={15} />
          </button>
        </Panel>
      </div>
      <section className="production-summary">
        <strong>Какво произвежда {factory.name}?</strong>
        <p>
          {factory.product} · {factory.sector}
          {factory.about?.unit && ` · ${factory.about.unit}`}
        </p>
        {factory.about?.description && (
          <p className="factory-about-description">
            {factory.about.description}
          </p>
        )}
        {factory.about?.goal && (
          <p>
            <strong>Цел:</strong> {factory.about.goal}
          </p>
        )}
        {factory.about?.quality && (
          <p>
            <strong>Годно изделие:</strong> {factory.about.quality}
          </p>
        )}
        {factory.about?.notes && (
          <p className="factory-about-description">
            <strong>Бележки:</strong> {factory.about.notes}
          </p>
        )}
        <small>
          {factory.id.startsWith("firm-") &&
          factory.baseline.machines.map((m) => m.name).join("|") ===
            "Подготовка|Обработка"
            ? "Примерна подредба:"
            : "Процес:"}{" "}
          {factory.baseline.machines.map((m) => m.name).join(" → ")}
        </small>
        <details>
          <summary>Оборудване и модели</summary>
          {factory.baseline.machines.map((m) => (
            <p key={m.id}>
              {m.name}:{" "}
              {equipmentMode(m) === "generic"
                ? "Базова машина · моделни допускания" +
                  (m.model
                    ? " · " +
                      [m.manufacturer, m.model].filter(Boolean).join(" ")
                    : "")
                : [m.manufacturer, m.model].filter(Boolean).join(" · ")}
            </p>
          ))}
        </details>
      </section>
      <div className="provenance">
        <Database size={13} /> {factory.source.attribution}{" "}
        <span>Измервания ≠ симулационни допускания</span>
      </div>
    </>
  );
}
export function Analytics({ shifts, stops, all }: HistoricalProps) {
  const factory = useFactory();
  const m = metrics(shifts);
  const before = metrics(all.before.shifts.data),
    after = metrics(all.after.shifts.data);
  const comparison = [
    {
      name: factory.datasets.before.label,
      oee: (before.meanOee ?? 0) * 100,
      availability: (before.availability ?? 0) * 100,
      quality: (before.quality ?? 0) * 100,
    },
    {
      name: factory.datasets.after.label,
      oee: (after.meanOee ?? 0) * 100,
      availability: (after.availability ?? 0) * 100,
      quality: (after.quality ?? 0) * 100,
    },
  ];
  return (
    <>
      <PageHeading
        eyebrow="ИСТОРИЧЕСКИ ИЗМЕРВАНИЯ"
        title="Производствен анализ"
        description="Сравнение с ясни знаменатели и проследими източници."
      />
      <div className="kpi-grid">
        <Kpi label="Среден записан OEE" value={percent(m.meanOee)} />
        <Kpi label="Претеглен записан OEE" value={percent(m.weightedOee)}>
          <span>Тегло: планирано време</span>
        </Kpi>
        <Kpi
          label="Добри / планиран час"
          value={number(m.goodPerHour, 1)}
          unit="бр."
        />
        <Kpi
          label="Дял брак"
          value={m.total ? percent(m.scrap / m.total) : "—"}
        />
      </div>
      <Panel title="История на ефективността">
        <TrendChart shifts={shifts} height={300} />
      </Panel>
      <div className="two-columns">
        <Panel title="Сравнение на периодите">
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison} barGap={10}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="name" {...axis} />
                <YAxis unit="%" {...axis} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v) => `${number(Number(v), 2)}%`}
                />
                <Legend
                  iconType="circle"
                  itemSorter={null}
                  iconSize={8}
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(label) => <span className="muted">{label}</span>}
                />
                <Bar
                  isAnimationActive={false}
                  name="Среден записан OEE"
                  dataKey="oee"
                  fill={c.cyan}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
                <Bar
                  isAnimationActive={false}
                  name="Наличност · отношение на суми"
                  dataKey="availability"
                  fill="color-mix(in srgb, var(--cyan) 60%, var(--surface))"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
                <Bar
                  isAnimationActive={false}
                  name="Качество · отношение на суми"
                  dataKey="quality"
                  fill="color-mix(in srgb, var(--cyan) 30%, var(--surface))"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footer">
            Пълните периоди · различен брой смени и продуктов състав
          </div>
        </Panel>
        <Panel title="Нормализирано сравнение">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Показател</th>
                  <th>Преди</th>
                  <th>След</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Смени", number(before.count), number(after.count)],
                  [
                    "Добри бройки / планиран час",
                    number(before.goodPerHour, 1),
                    number(after.goodPerHour, 1),
                  ],
                  [
                    "Непланирани минути / планиран час",
                    number(before.unplannedPerHour, 2),
                    number(after.unplannedPerHour, 2),
                  ],
                  [
                    "Качество · Σдобри / Σобщо",
                    percent(before.quality),
                    percent(after.quality),
                  ],
                  [
                    "Среден OEE",
                    percent(before.meanOee),
                    percent(after.meanOee),
                  ],
                  [
                    "Претеглен записан OEE",
                    percent(before.weightedOee),
                    percent(after.weightedOee),
                  ],
                ].map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, i) => (
                      <td key={i}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Note>
            {factory.source.kind === "synthetic"
              ? "Разликата е зададена от генератора на демо данни и не доказва реално подобрение на фабрика."
              : "Наблюдаваната разлика не доказва сама по себе си причинен ефект от внедрените подобрения."}
          </Note>
        </Panel>
      </div>
      <Panel title="Производство и брак по смени">
        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={shifts}>
              <CartesianGrid stroke={c.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={monthDate}
                minTickGap={50}
                {...axis}
              />
              <YAxis {...axis} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(v) => monthDate(String(v))}
                formatter={(v) => `${number(Number(v))} бр.`}
              />
              <Bar
                isAnimationActive={false}
                dataKey="goodQuantity"
                name="Добри бройки"
                stackId="units"
                fill={c.cyan}
              />
              <Bar
                isAnimationActive={false}
                dataKey={(r: Shift) => r.totalQuantity - r.goodQuantity}
                name="Брак"
                stackId="units"
                fill={c.amber}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      {stops.length > 0 && <HistoricalReplay stops={stops} />}
      <ShiftTable shifts={shifts} />
    </>
  );
}
function ShiftTable({ shifts }: { shifts: Shift[] }) {
  const [page, setPage] = useState(0);
  const safePage = Math.min(
    page,
    Math.max(0, Math.ceil(shifts.length / 12) - 1),
  );
  return (
    <Panel
      title="Регистър на смените"
      action={
        <DownloadButton
          label="Експорт JSON"
          filename="factorymind-shifts.json"
          data={shifts}
        />
      }
    >
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>OEE</th>
              <th>Наличност</th>
              <th>Производителност</th>
              <th>Добри бройки</th>
              <th>Непланиран престой</th>
            </tr>
          </thead>
          <tbody>
            {shifts.slice(safePage * 12, safePage * 12 + 12).map((r) => (
              <tr key={r.sourceRow}>
                <td>{monthDate(r.date)}</td>
                <td>{percent(r.oee, 2)}</td>
                <td>{percent(r.availability, 2)}</td>
                <td className={r.performance > 1 ? "warning-text" : ""}>
                  {percent(r.performance, 2)}
                  {r.performance > 1 ? " ⚠" : ""}
                </td>
                <td>{number(r.goodQuantity)}</td>
                <td>{number(r.unplannedStopSeconds / 60, 1)} мин.</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!shifts.length && <Empty>Няма данни за този период.</Empty>}
      <div className="chart-footer">
        <span>{shifts.length} записа</span>
        <div className="button-group">
          <button
            disabled={safePage === 0}
            className="button subtle small"
            onClick={() => setPage(safePage - 1)}
          >
            Назад
          </button>
          <span>
            {safePage + 1} / {Math.max(1, Math.ceil(shifts.length / 12))}
          </span>
          <button
            disabled={(safePage + 1) * 12 >= shifts.length}
            className="button subtle small"
            onClick={() => setPage(safePage + 1)}
          >
            Напред
          </button>
        </div>
      </div>
    </Panel>
  );
}
export function locationLabel(location: string) {
  return (
    (
      {
        "EXTRUDER PRESS": "Екструдерна преса",
        "HACKING STATION": "Станция за подреждане",
        CUTTER: "Режеща машина",
        DRYER: "Сушилня",
        KILN: "Пещ",
        PACKAGING: "Опаковане",
        "HYDRAULIC ELEVATOR (UNLOADING)": "Хидравличен асансьор · разтоварване",
        "HYDRAULIC ELEVATOR (LOADING)": "Хидравличен асансьор · зареждане",
      } as Record<string, string>
    )[location] ?? location
  );
}
const clayStations: Record<string, string> = {
  "EXTRUDER PRESS": "extruder",
  CUTTER: "cutter",
  "HACKING STATION": "hacking",
  DRYER: "dryer",
  KILN: "kiln",
  PACKAGING: "packaging",
};
const diagnosticEquipment: Record<string, string> = {
  "KILN CAR TRANSPORTER (EXIT)": "Транспортьор на вагонетки · изход",
  "LINE 52": "Линия 52",
};

function ParetoTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
}) {
  const lines: string[] = [];
  for (const word of (payload?.value ?? "").split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length < 19)
      lines[lines.length - 1] += " " + word;
    else lines.push(word);
  }
  return (
    <text x={x} y={y + 12} fill={c.text} fontSize={11} textAnchor="middle">
      <title>{payload?.value}</title>
      {lines.slice(0, 4).map((line, i) => (
        <tspan key={i} x={x} dy={i ? 13 : 0}>
          {i === 3 && lines.length > 4 ? line + "…" : line}
        </tspan>
      ))}
    </text>
  );
}

export function Diagnostics({ stops, shifts }: HistoricalProps) {
  const [by, setBy] = useState<"location" | "cause">("location");
  const [type, setType] = useState("Unplanned");
  const d = diagnostics(stops);
  const filtered = stops.filter((r) => type === "all" || r.type === type);
  const ranked = pareto(filtered, by);
  const top = ranked[0];
  const factory = useFactory();
  const sourceId = factory.sourceFactoryId ?? factory.id;
  const labelFor = (name: string) => {
    if (by === "cause") return name;
    const stationId =
      sourceId === "heavy-clay"
        ? clayStations[name]
        : builtinFactories
            .find((item) => item.id === sourceId)
            ?.baseline.machines.find((machine) => machine.name === name)?.id;
    return (
      factory.baseline.machines.find((machine) =>
        stationId ? machine.id === stationId : machine.name === name,
      )?.name ??
      (sourceId === "heavy-clay"
        ? (diagnosticEquipment[name] ?? locationLabel(name))
        : name)
    );
  };
  const chartData = ranked
    .slice(0, 8)
    .map((r) => ({ ...r, label: labelFor(r.name) }));
  const heading = (
    <PageHeading
      eyebrow="ОТ ПРЕСТОЙ КЪМ ДЕЙСТВИЕ"
      title="Интелигентна диагностика"
      description="Класирайте загубите по време, проверете причините и определете следващата стъпка."
    />
  );
  if (!stops.length)
    return (
      <>
        {heading}
        <Empty>
          Няма качени данни за престои за този период. Ефективността, смените и
          симулацията работят и без тях. За причините за спиранията добавете
          файл с престои от Център за данни.
        </Empty>
      </>
    );
  return (
    <>
      {heading}
      <div className="kpi-grid">
        <Kpi label="Регистрирани събития" value={number(d.events)} />
        <Kpi
          label="Средна продължителност"
          value={number(d.meanMinutes, 2)}
          unit="мин."
        />
        <Kpi label="Събития FAILURE" value={number(d.failures)} />
        <Kpi
          label="Непланиран престой"
          value={number(d.unplanned / 60, 1)}
          unit="ч"
        />
      </div>
      <Note>
        Непланирано време от събитията: {number(d.unplanned, 2)} мин. От
        записите за смени: {number(metrics(shifts).unplannedStops / 60, 2)} мин.
        Проверете съгласуваността на двата източника; не сумирайте времената
        помежду им.
      </Note>
      <div className="toolbar">
        <div className="segmented">
          <button
            className={by === "location" ? "active" : ""}
            onClick={() => setBy("location")}
          >
            По оборудване
          </button>
          <button
            className={by === "cause" ? "active" : ""}
            onClick={() => setBy("cause")}
          >
            По причина
          </button>
        </div>
        <select
          aria-label="Класификация на престоя"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="Unplanned">Непланиран престой</option>
          <option value="Planned - Included in OEE">
            Планиран · включен в OEE
          </option>
          <option value="Planned - Not included in OEE">
            Планиран · извън OEE
          </option>
          <option value="all">Всички категории</option>
        </select>
      </div>
      <Panel
        title="Pareto анализ"
        action={
          <span className="badge">
            Топ 8 · натрупване спрямо всички събития
          </span>
        }
      >
        <div className="pareto-chart-scroll">
          <div className="chart-box tall">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ left: 0, right: 0 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  interval={0}
                  height={62}
                  axisLine={false}
                  tickLine={false}
                  tick={<ParetoTick />}
                />
                <YAxis yAxisId="minutes" {...axis} />
                <YAxis
                  yAxisId="percent"
                  orientation="right"
                  domain={[0, 100]}
                  unit="%"
                  {...axis}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(label, items) => {
                    const original = items?.[0]?.payload?.name;
                    return original && original !== label
                      ? `${label} (${original})`
                      : label;
                  }}
                  formatter={(v, name) => [
                    `${number(Number(v), 1)}${name === "Натрупан дял" ? "%" : " мин."}`,
                    name,
                  ]}
                />
                <Bar
                  isAnimationActive={false}
                  yAxisId="minutes"
                  dataKey="minutes"
                  name="Престой"
                  fill={c.cyan}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={65}
                />
                <Line
                  isAnimationActive={false}
                  yAxisId="percent"
                  dataKey="cumulative"
                  name="Натрупан дял"
                  stroke={c.amber}
                  strokeWidth={2}
                  dot={{ r: 4 }}
                />
                <ReferenceLine
                  yAxisId="percent"
                  y={80}
                  stroke={c.amber}
                  strokeDasharray="4 4"
                  label={{ value: "80%", fill: c.amber, fontSize: 11 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Panel>
      <div className="two-columns">
        <Panel title="Какво да проверим първо">
          <div className="recommendation">
            <span className="recommendation-index">01</span>
            <div>
              <h3>{top ? labelFor(top.name) : "Няма събития"}</h3>
              <p>
                {top
                  ? `${number(top.minutes, 1)} минути в ${top.count} събития — ${percent(top.share)} от избраната категория.`
                  : "Няма данни за текущия филтър."}
              </p>
              <p className="muted">
                Прегледайте операторските бележки и разграничете проблеми с
                оборудване, материали и организация. Проверете хипотезата в
                Scenario Lab.
              </p>
            </div>
          </div>
          <Note>
            Най-големият престой определя приоритет за разследване, а не
            доказано капацитетно тясно място. MTBF и MTTR не се изчисляват без
            потвърдена експозиция и ремонтна класификация.
          </Note>
        </Panel>
        <Panel title="Класификация на времето">
          <div className="stat-row">
            <span>Непланирано</span>
            <strong>{number(d.unplanned, 1)} мин.</strong>
          </div>
          <div className="stat-row">
            <span>Планирано · включено в OEE</span>
            <strong>{number(d.included, 1)} мин.</strong>
          </div>
          <div className="stat-row">
            <span>Планирано · извън OEE</span>
            <strong>{number(d.excluded, 1)} мин.</strong>
          </div>
          <p className="muted micro">
            Това са сборове на регистрирани събития. При застъпване те не са
            уникално време на престой на цялата линия.
          </p>
        </Panel>
      </div>
      <Panel
        title="Класация на загубите"
        action={
          <DownloadButton filename="factorymind-pareto.json" data={ranked} />
        }
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{by === "location" ? "Оборудване" : "Причина"}</th>
                <th>Събития</th>
                <th>Минути</th>
                <th>Дял</th>
                <th>Натрупване</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => (
                <tr key={r.name}>
                  <td className="muted">{String(i + 1).padStart(2, "0")}</td>
                  <td title={r.name}>{labelFor(r.name)}</td>
                  <td>{r.count}</td>
                  <td>{number(r.minutes, 1)}</td>
                  <td>{percent(r.share)}</td>
                  <td>
                    <div className="table-bar">
                      <span style={{ width: `${r.cumulative}%` }} />
                    </div>
                    {number(r.cumulative, 1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="intro">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>
          {title}
          <span>.</span>
        </h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function DataManager({
  all,
  role,
  files,
  business,
  owner,
  onActivate,
}: {
  all: Historical;
  role: Role | null;
  files?: BusinessFiles;
  business?: Business;
  owner?: string;
  onActivate?: (
    files: BusinessFiles,
    source: FactoryProfile["source"],
  ) => Promise<void>;
}) {
  const factory = useFactory();
  const [preview, setPreview] = useState<{
    name: string;
    kind: "oee" | "downtime";
    parsed: Parsed<Shift> | Parsed<Downtime>;
    text: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<"oee" | "downtime">("oee");
  async function pick(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    setMessage("");
    setPreview(null);
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 15 * 1024 * 1024)
        throw Error("Максималният размер е 15 MB.");
      const text = await file.text();
      const parsed = kind === "oee" ? parseOee(text) : parseDowntime(text);
      setPreview({ name: file.name, kind, parsed, text });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Грешка при прочитане.");
    }
    event.target.value = "";
  }
  async function commit() {
    if (!preview || !can(role, "import") || !supabase) return;
    setBusy(true);
    setError("");
    try {
      if (
        preview.parsed.report.factoryIds?.some(
          (id) => id !== factory.id && id !== factory.sourceFactoryId,
        )
      )
        throw Error(
          "Файлът е обозначен за друга фабрика. Изберете съответния профил преди запис.",
        );
      if (preview.parsed.report.rejected)
        throw Error(
          "Импортът е спрян: има отхвърлени записи. Изтеглете отчета и коригирайте файла.",
        );
      const bytes = new TextEncoder().encode(preview.text);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const checksum = [...new Uint8Array(digest)]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("");
      const { error } = await supabase.rpc("import_dataset", {
        dataset_name: preview.name,
        dataset_kind: preview.kind,
        records: preview.parsed.data,
        quality_report: {
          ...preview.parsed.report,
          factoryProfileId: factory.id,
        },
        checksum,
      });
      if (error) throw error;
      pulseConfirm();
      setMessage(
        "Нова неизменяема версия е записана в базата. Графиките остават върху избрания референтен или демонстрационен набор.",
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : String((e as { message?: string }).message ?? e),
      );
    } finally {
      setBusy(false);
    }
  }
  const sources = [
    {
      slot: "beforeOee" as FileSlot,
      path: factory.datasets.before.oee,
      result: all.before.shifts,
    },
    {
      slot: "afterOee" as FileSlot,
      path: factory.datasets.after.oee,
      result: all.after.shifts,
    },
    {
      slot: "beforeDowntime" as FileSlot,
      path: factory.datasets.before.downtime,
      result: all.before.stops,
    },
    {
      slot: "afterDowntime" as FileSlot,
      path: factory.datasets.after.downtime,
      result: all.after.stops,
    },
  ].map((s) => ({
    ...s,
    name: files?.[s.slot]?.name ?? s.path.split("/").pop()!,
  }));
  return (
    <>
      <PageHeading
        eyebrow="ПРОСЛЕДИМОСТ И КАЧЕСТВО"
        title="Център за данни"
        description="Всеки показател започва с проверен източник. Оригиналите остават непроменени."
      />
      <DataGuide />
      <div className="two-columns">
        <Panel title="Проверка на CSV файл">
          <select
            aria-label="Схема на CSV"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as "oee" | "downtime");
              setPreview(null);
            }}
          >
            <option value="oee">Производствени смени · OEE</option>
            <option value="downtime">Събития за престой</option>
          </select>
          <label className="upload-zone">
            <UploadCloud size={32} />
            <strong>Изберете CSV за проверка</strong>
            <span>UTF-8 · до 15 MB · оригинални схеми</span>
            <input type="file" accept=".csv,text/csv" onChange={pick} />
          </label>
          <p className="micro muted">
            Проверката се извършва локално в браузъра. Записването в базата
            изисква администраторски профил.
          </p>
        </Panel>
        <Panel title="Произход на избраните данни">
          <div className="source-card">
            <div className="source-icon">
              <Database size={24} />
            </div>
            <div>
              <h3>{factory.name}</h3>
              <p>{factory.sector}</p>
              <span
                className={`badge ${factory.source.kind === "synthetic" ? "amber" : "success"}`}
              >
                <ShieldCheck size={12} />
                {factory.source.kind === "synthetic"
                  ? "СИНТЕТИЧНИ"
                  : factory.source.license}
              </span>
            </div>
          </div>
          <p className="muted">{factory.source.attribution}</p>
          {factory.source.url && (
            <a
              className="button subtle"
              href={factory.source.url}
              target="_blank"
              rel="noreferrer"
            >
              Източник <ExternalLink size={14} />
            </a>
          )}
          {factory.id === "heavy-clay" ? (
            <a
              className="text-button"
              href="/reports/phase-1.html"
              target="_blank"
              rel="noreferrer"
            >
              Пълен отчет от Етап 1 <ArrowUpRight size={14} />
            </a>
          ) : factory.id === "lumos-led" ? (
            <>
              <a
                className="button subtle"
                href="/data/lumos-led/factory.lumos-led.json"
                download
              >
                Профил на LED линията · JSON
              </a>
              <a
                className="text-button"
                href="/data/lumos-led/README.txt"
                target="_blank"
                rel="noreferrer"
              >
                Произход и допускания <ExternalLink size={14} />
              </a>
            </>
          ) : null}
        </Panel>
      </div>
      {error && <Note tone="error">{error}</Note>}
      {message && <Note>{message}</Note>}
      {preview && (
        <Panel
          title={`Преглед · ${preview.name}`}
          action={
            <DownloadButton
              label="Отчет за проверката"
              filename="factorymind-import-quality.json"
              data={preview.parsed.report}
            />
          }
        >
          {preview.parsed.report.sourceKind === "synthetic" && (
            <Note tone="warning">
              Този файл съдържа синтетични демонстрационни записи.
            </Note>
          )}
          <QualitySummary report={preview.parsed.report} />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {Object.keys(preview.parsed.data[0] ?? {}).map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.parsed.data.slice(0, 5).map((r, i) => (
                  <tr key={i}>
                    {Object.values(r).map((v, j) => (
                      <td key={j}>{String(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="button primary"
            disabled={
              !can(role, "import") ||
              busy ||
              !!preview.parsed.report.rejected ||
              !preview.parsed.data.length
            }
            onClick={commit}
          >
            <Database size={15} />
            {busy ? "Записване…" : "Запиши нова версия в базата"}
          </button>
        </Panel>
      )}
      <Panel
        title="Набори на избраната фабрика"
        action={
          <DownloadButton
            label="Одит JSON"
            filename={`quality-${factory.id}.json`}
            data={sources.map((s) => ({
              file: s.name,
              report: s.result.report,
            }))}
          />
        }
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Източник</th>
                <th>Записи</th>
                <th>Празни редове</th>
                <th>Празни колони</th>
                <th>Маркирания</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.name}>
                  <td>
                    <FileSpreadsheet size={15} className="table-icon" />
                    {s.name}
                  </td>
                  <td>{s.result.report.records}</td>
                  <td>{s.result.report.blankRows}</td>
                  <td>{s.result.report.emptyColumns}</td>
                  <td>
                    <span
                      className={
                        s.result.report.issues.length
                          ? "warning-text"
                          : "success-text"
                      }
                    >
                      {s.result.report.issues.length}
                    </span>
                  </td>
                  <td>
                    <a
                      href={s.path}
                      onClick={(e) => {
                        const file = files?.[s.slot];
                        if (file) {
                          e.preventDefault();
                          download(
                            file.name,
                            file.text,
                            "text/csv;charset=utf-8",
                          );
                        }
                      }}
                      download
                      aria-label={`Изтегли ${s.name}`}
                    >
                      <FileDown size={16} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <DatasetActivation
        business={business}
        owner={owner}
        preview={preview}
        onActivate={onActivate}
      />
      <ImportHistory
        role={role}
        onSelect={(file) => {
          setKind(file.kind);
          setError("");
          setPreview({
            ...file,
            parsed:
              file.kind === "oee"
                ? parseOee(file.text)
                : parseDowntime(file.text),
          });
        }}
      />
    </>
  );
}
function ImportHistory({
  role,
  onSelect,
}: {
  role: Role | null;
  onSelect: (file: {
    name: string;
    kind: "oee" | "downtime";
    text: string;
  }) => void;
}) {
  const factory = useFactory();
  const [records, setRecords] = useState<
    {
      id: string;
      name: string;
      kind: "oee" | "downtime";
      created_at: string;
      quality_report: {
        sourceKind?: string;
        factoryProfileId?: string;
        factoryIds?: string[];
      };
    }[]
  >([]);
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    if (!supabase || !can(role, "import")) return;
    setStatus("Зареждане…");
    const { data, error } = await supabase
      .from("datasets")
      .select("id,name,kind,created_at,checksum,quality_report")
      .eq("quality_report->>factoryProfileId", factory.id)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) {
      setStatus(error.message);
      return;
    }
    setRecords(
      (data ?? []).filter(
        (r) => r.quality_report?.factoryProfileId === factory.id,
      ),
    );
    setStatus(data?.length ? "" : "Няма импорти в свързаната база.");
  }
  async function restore(record: (typeof records)[number]) {
    if (!supabase || busy) return;
    setBusy(true);
    setStatus("Зареждане…");
    try {
      const rows: Record<string, unknown>[] = [];
      for (let offset = 0; ; offset += 500) {
        const result = await supabase
          .from(record.kind === "oee" ? "production_shifts" : "downtime_events")
          .select("*")
          .eq("dataset_id", record.id)
          .order("source_row")
          .range(offset, offset + 499);
        if (result.error) throw result.error;
        rows.push(...(result.data ?? []));
        if (rows.length > 20000) throw Error("Невалиден брой архивни записи.");
        if ((result.data?.length ?? 0) < 500) break;
      }
      const text = archiveCsv(record.kind, rows, {
        datasetId: record.id,
        factoryId: record.quality_report.factoryIds?.[0] ?? factory.id,
        synthetic: record.quality_report.sourceKind === "synthetic",
      });
      onSelect({ name: `restored-${record.id}.csv`, kind: record.kind, text });
      setStatus(
        "Архивът е зареден за проверка. Активирането е отделно действие.",
      );
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel
      title="История на импорта"
      action={
        <button
          className="button subtle"
          disabled={!can(role, "import") || busy}
          onClick={load}
        >
          Зареди от базата
        </button>
      }
    >
      {!can(role, "import") ? (
        <Empty>Достъпно за администратор след свързване на Supabase.</Empty>
      ) : (
        <>
          <Note>
            Показват се личните импорти за тази фабрика. Възстановеният CSV е
            производен от нормализираните записи, не оригиналният файл.
            Проверете го преди активиране.
          </Note>
          <p className="muted">{status || "Заредете последните 30 версии."}</p>
          {records.map((record) => (
            <div className="am-record" key={record.id}>
              <strong>{record.name}</strong>
              <p>{record.created_at}</p>
              <button
                className="button subtle"
                disabled={busy}
                onClick={() => void restore(record)}
              >
                Зареди за активиране
              </button>
            </div>
          ))}
        </>
      )}
    </Panel>
  );
}

function QualitySummary({ report }: { report: QualityReport }) {
  return (
    <>
      <div className="quality-grid">
        <div>
          <Check size={17} />
          <strong>{report.records}</strong>
          <span>валидни</span>
        </div>
        <div>
          <Layers3 size={17} />
          <strong>{report.blankRows}</strong>
          <span>празни редове</span>
        </div>
        <div>
          <AlertTriangle size={17} />
          <strong>{report.issues.length}</strong>
          <span>маркирания</span>
        </div>
        <div>
          <FileSpreadsheet size={17} />
          <strong>{report.rejected}</strong>
          <span>отхвърлени</span>
        </div>
      </div>
      {report.issues.length > 0 && (
        <div className="issue-list">
          {report.issues.slice(0, 20).map((i, k) => (
            <div key={k}>
              <span
                className={
                  i.severity === "error" ? "error-text" : "warning-text"
                }
              >
                Ред {i.row} · {i.field}
              </span>
              <p>{i.message}</p>
            </div>
          ))}
          {report.issues.length > 20 && (
            <p>Още {report.issues.length - 20} маркирания в пълния отчет.</p>
          )}
        </div>
      )}
    </>
  );
}
export function Methodology({ all }: { all: Historical }) {
  const factory = useFactory();
  return (
    <>
      <PageHeading
        eyebrow="ПРОЗРАЧЕН МОДЕЛ"
        title="Методология и доверие"
        description="Какво измерваме, какво допускаме и как да проверите всеки резултат."
      />
      <div className="methodology-grid">
        <Panel title="01 · Исторически показатели">
          <p>
            OEE = наличност × производителност × качество. Източникът съдържа
            записан OEE за всяка смяна. Таблото показва аритметичната му средна;
            анализът отделно показва средна, претеглена по планирано време.
          </p>
          <div className="formula">
            Σ(OEEᵢ × планирано времеᵢ) / Σпланирано времеᵢ
          </div>
          <p>
            Наличност = Σ(добро + бавно производствено време) / Σпланирано
            време. Качество = Σдобри / Σобщо бройки. Производителност-кандидат =
            Σобщо / Σидеално количество.{" "}
            {factory.id === "heavy-clay"
              ? "Последната единица е противоречива в README."
              : "При синтетичния LED пример идеалният капацитет е зададено допускане."}
          </p>
          <Note tone="warning">
            Произведението на трите отношения на суми не се представя като
            доказан общ физически OEE. Стойностите над 100% не се коригират.
          </Note>
        </Panel>
        <Panel title="02 · Състояние на данните">
          <p>
            {factory.source.label}. Записи за смени:{" "}
            {all.before.shifts.data.length} и {all.after.shifts.data.length}.
            Събития за престой: {all.before.stops.data.length} и{" "}
            {all.after.stops.data.length}.
          </p>
          <p>
            Дубликати в четирите файла:{" "}
            {[
              all.before.shifts,
              all.after.shifts,
              all.before.stops,
              all.after.stops,
            ].reduce((n, p) => n + p.report.duplicates, 0)}
            . Отхвърлени записи:{" "}
            {[
              all.before.shifts,
              all.after.shifts,
              all.before.stops,
              all.after.stops,
            ].reduce((n, p) => n + p.report.rejected, 0)}
            .
          </p>
          {factory.source.kind === "synthetic" ? (
            <Note tone="warning">
              Всички записи са генерирани за демонстрация. Не са реални
              измервания на {factory.name}; не са доказателство за ефективност.
            </Note>
          ) : (
            <p>
              Необичайните стойности се запазват и маркират. За оригиналните
              данни вижте одита от Етап 1.
            </p>
          )}
          {factory.id === "heavy-clay" && (
            <a
              className="button subtle"
              href="/reports/phase-1.html"
              target="_blank"
              rel="noreferrer"
            >
              Пълен възпроизводим одит <ExternalLink size={14} />
            </a>
          )}
        </Panel>
        <Panel title="03 · Симулационен алгоритъм">
          <p>
            Фиксирана стъпка от една секунда. Машините се обновяват от края към
            началото, така че единица преминава най-много един етап за секунда.
            Капацитетът в бройки/минута се натрупва с дробен остатък; преместват
            се цели бройки.
          </p>
          <p>
            Крайни междинни буфери определят блокиране и изчакване. При отказ
            машината спира за зададения ремонт. Вероятност за отказ за секунда:
            1 − exp(−1 / (60 × среден интервал)). Seed определя отделни потоци
            за отказите и качеството. Отказите използват фиксиран брой случайни
            стойности на секунда, така че промяна в производството сама по себе
            си да не размества случайните откази.
          </p>
          <div className="formula">
            Въведени = добри + брак + наличност в буферите
          </div>
          <p>
            Скоростта на анимацията променя броя изчислени секунди, не
            физическата стъпка. Време с поне една спряна машина е „засегнато
            време“, а не доказан престой на цялата линия.
          </p>
        </Panel>
        <Panel title="04 · Допускания и граници">
          <p>{factory.assumptions}</p>
          <p>
            Моделът не е калибриран или валидиран спрямо независим фабричен
            период. Не заявяваме процент точност. Не управлява реално
            оборудване.
          </p>
          <p>
            Ограниченото търсене изпробва базовия сценарий и две промени за
            всяка машина при един seed. Класацията важи за изпробваните
            варианти; глобална оптималност и статистическа значимост не са
            доказани.
          </p>
        </Panel>
        <Panel title="05 · Финансови оценки">
          <p>
            Маржът на добра бройка е принос след променливи разходи. Месечна
            полза = разлика в приноса на час × работни часове. Нетна полза =
            полза за периода − инвестиция.
          </p>
          <div className="formula">ROI = нетна полза / инвестиция</div>
          <p>
            Откупуване = инвестиция / положителна месечна полза. При нулева
            инвестиция ROI не е определен; при неположителна полза няма изчислим
            срок. Оценката за възможностна загуба не е допълнителен приход и не
            се добавя повторно към ползата.
          </p>
        </Panel>
        <Panel title="06 · Авторство и лиценз">
          <p>
            {factory.source.attribution} Лиценз: {factory.source.license}.
            Източниковите файлове се запазват; нормализацията е отделна
            обработка.
          </p>
          {factory.source.url && (
            <a
              className="text-button"
              href={factory.source.url}
              target="_blank"
              rel="noreferrer"
            >
              Източник <ExternalLink size={14} />
            </a>
          )}
        </Panel>
      </div>
    </>
  );
}
