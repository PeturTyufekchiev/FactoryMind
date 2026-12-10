import { IndustrialMachine } from "./IndustrialMachine";
import { ExtraMachine, isExtraMachine } from "./ExtraMachines";
import { number } from "./ui";
import { useId, useRef, type CSSProperties } from "react";
import { lineGeometry, routePath } from "../domain/layout";
import {
  downProgress,
  downRemaining,
  formatCountdown,
  trackDownTotals,
} from "../domain/repair-progress";
import type {
  MachineRuntime,
  SimConfig,
  SimState,
  MachineState,
  MachineVisual,
} from "../domain/simulation";
import {
  beltActivity,
  machineFeeds,
  type BeltMemory,
} from "../domain/belt-activity";
import { useFactory } from "../lib/factory-context";
import { LedMachine, LedBulb } from "./LedMachine";
export const states: Record<MachineState, { label: string; color: string }> = {
  running: { label: "Работи", color: "#43d7b0" },
  idle: { label: "В покой", color: "#7f91a8" },
  warning: { label: "Почти пълен буфер", color: "#f2bb67" },
  breakdown: { label: "Авария", color: "#fb7185" },
  maintenance: { label: "Поддръжка", color: "#a78bfa" },
  blocked: { label: "Блокирана", color: "#f59e0b" },
  starved: { label: "Изчаква материал", color: "#7f91a8" },
};
function ClayMachine({ index, color }: { index: number; color: string }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M-48 20 L0 43 L50 18 L2 -6Z" fill="#0c1729" stroke="#29405b" />
      {index === 0 ? (
        <>
          <path
            d="M-36 4V-27L-8 -42L24 -27V4L-6 20Z"
            fill="#24374a"
            stroke="#547087"
          />
          <path d="M-8 -42V-12L24 4V-27Z" fill="#38556a" />
          <path d="M-36 -27L-8 -12L24 -27L-8 -42Z" fill="#46657a" />
          <path
            d="M-23 -34V-58L-7 -66L9 -58V-35"
            fill="#2e465b"
            stroke="#648296"
          />
          <path d="M-23 -58L-7 -49L9 -58L-7 -66Z" fill="#7190a0" />
          <path d="M-8 -12L-8 19" stroke="#6d8b9d" />
          <path d="M22 -12L44 -1V12L23 2Z" fill="#5c7788" />
          <ellipse
            cx="43"
            cy="6"
            rx="5"
            ry="8"
            fill="#0d1d2b"
            stroke="#7197a6"
          />
        </>
      ) : null}
      {index === 1 ? (
        <>
          <path
            d="M-35 12V-34L-16 -45L29 -23V24L10 34Z"
            fill="#294156"
            stroke="#607c90"
          />
          <path d="M-16 -45V2L29 24V-23Z" fill="#36546a" />
          <path d="M-35 -34L10 -12L29 -23L-16 -45Z" fill="#56768a" />
          <path d="M-26 7V-20L4 -5V22Z" fill="#0d1c2b" />
          <path d="M-23 -11L3 2M-23 -5L3 8" stroke="#83a4b1" />
          <path d="M-19 -28L4 -16" stroke={color} strokeWidth="3" />
        </>
      ) : null}
      {index === 2 ? (
        <>
          <path
            d="M-33 18V-5L3 -23L37 -6V18L1 36Z"
            fill="#304d62"
            stroke="#65899a"
          />
          <path d="M-33 -5L1 12L37 -6L3 -23Z" fill="#4a7084" />
          <path
            d="M-10 -6V-26L-29 -43L-17 -50L5 -31V-12"
            fill="#81a0ad"
            stroke="#9bb6bf"
          />
          <path
            d="M-22 -46L-8 -69L5 -63L-6 -40"
            fill="#4b8095"
            stroke="#83b1c3"
          />
          <circle cx="-16" cy="-45" r="6" fill="#20384f" stroke={color} />
          <path
            d="M-7 -67L18 -62L24 -49L11 -43L2 -56"
            fill="#7197a9"
            stroke="#a2bcc9"
          />
          <path
            d="M24 -49L28 -37L19 -33L14 -43"
            stroke={color}
            strokeWidth="5"
          />
        </>
      ) : null}
      {index === 3 ? (
        <>
          <path
            d="M-39 10V-44L-5 -61L38 -40V15L4 32Z"
            fill="#2a4357"
            stroke="#62849a"
          />
          <path d="M-5 -61V-7L38 15V-40Z" fill="#3d5c70" />
          <path d="M-39 -44L4 -23L38 -40L-5 -61Z" fill="#55788b" />
          {[-25, -15, -5, 5, 15].map((x, i) => (
            <path
              key={i}
              d={`M${x} ${-33 + i * 5}v28`}
              stroke="#0e2436"
              strokeWidth="5"
            />
          ))}
          <path d="M12 -20L29 -12V3L12 -5Z" fill="#132d40" />
          <path d="M15 -15L25 -10" stroke={color} strokeWidth="2" />
          <path
            d="M-16 -63q-7 -9 0 -18m14 13q-7 -9 0 -18"
            className="steam"
            stroke="#6b98ad"
            fill="none"
          />
        </>
      ) : null}
      {index === 4 ? (
        <>
          <path
            d="M-42 12V-39Q-8 -69 37 -36V17L3 34Z"
            fill="#3b4149"
            stroke="#7e8490"
          />
          <path d="M-42 -39Q-8 -69 37 -36L3 -18Z" fill="#646773" />
          <path
            d="M-34 10V-28Q-12 -46 4 -16V28Z"
            fill="#171c27"
            stroke="#7d7980"
          />
          <path d="M-29 6V-22Q-13 -35 -1 -13V20Z" fill="#843a29" />
          <path
            d="M-25 3L-19 -16L-14 -8L-10 -20L-6 13Z"
            fill="#eeb16b"
            className="furnace"
          />
          <path
            d="M17 -54V-82L30 -88L39 -82V-45"
            fill="#426071"
            stroke="#7191a0"
          />
          <path d="M17 -82L29 -76L39 -82L30 -88Z" fill="#688798" />
        </>
      ) : null}
      {index === 5 ? (
        <>
          <path
            d="M-34 12V-24L-1 -40L34 -22V15L1 32Z"
            fill="#2e4b61"
            stroke="#6b8c9e"
          />
          <path d="M-34 -24L1 -6L34 -22L-1 -40Z" fill="#638597" />
          <path
            d="M-15 5V-11L1 -19L18 -11V6L1 15Z"
            fill="#b48859"
            stroke="#d6ac7c"
          />
          <path d="M-15 -11L1 -3L18 -11L1 -19Z" fill="#dbb386" />
          <path d="M1 -3V15" stroke="#7e5e44" />
          <path
            d="M-24 -30V-59L-12 -65L27 -45V-17"
            fill="none"
            stroke="#82a6b8"
            strokeWidth="5"
          />
          <path
            d="M-12 -65V-37L27 -17"
            fill="none"
            stroke="#4c7185"
            strokeWidth="4"
          />
          <path d="M3 -44V-25" stroke={color} strokeWidth="3" />
        </>
      ) : null}
      <circle cx="-29" cy="19" r="3" fill={color} />
    </g>
  );
}
/** The drawing of one machine, as the line and the picture catalog show it. */
export function Machine({
  index,
  color,
  visual,
  led,
}: {
  index: number;
  color: string;
  visual?: MachineVisual;
  led: boolean;
}) {
  if (visual && isExtraMachine(visual))
    return <ExtraMachine kind={visual} color={color} />;
  if (
    visual &&
    [
      "conveyor",
      "mixer",
      "tank",
      "cnc",
      "compressor",
      "inspection",
      "press",
      "palletizer",
    ].includes(visual)
  )
    return <IndustrialMachine kind={visual} color={color} />;
  if (
    (visual &&
      ["pcb", "led", "driver", "housing", "tester"].includes(visual)) ||
    (led && visual === "packaging")
  )
    return <LedMachine kind={visual!} color={color} />;
  if (visual === "generic")
    return (
      <g>
        <path
          d="M-35 5V-45L0 -60L35 -42V7L0 25Z"
          fill="#35536a"
          stroke="#92adbd"
        />
        <path d="M-24 -34L-2 -24V-3L-24 -13Z" fill="#142d40" stroke={color} />
        <circle cx="16" cy="0" r="3" fill={color} />
      </g>
    );
  const mapping: Record<string, number> = {
    extruder: 0,
    cutter: 1,
    robot: 2,
    dryer: 3,
    kiln: 4,
    packaging: 5,
  };
  return (
    <ClayMachine
      index={visual ? (mapping[visual] ?? 5) : index % 6}
      color={color}
    />
  );
}
/** Directions of the sparks over a machine that has broken down. */
const SPARKS: readonly (readonly [number, number])[] = [
  [-22, -18],
  [18, -24],
  [-10, -30],
  [26, -10],
  [-28, -6],
  [6, -34],
];

/** Remembers how long each current stop is, for the repair countdown rings. */
export function useDownTotals(machines: MachineRuntime[]) {
  const totals = useRef<number[]>([]);
  totals.current = trackDownTotals(totals.current, machines);
  return totals.current;
}

export { machineFeeds };

/** Which belts carry product now; remembers the last render's counts. */
export function useBeltActivity(config: SimConfig, state: SimState) {
  const memory = useRef<BeltMemory | null>(null);
  const next = beltActivity(
    memory.current,
    state,
    config.machines.map((m) => m.rate),
  );
  memory.current = next.memory;
  return next.active;
}

export function FactoryLine({
  config,
  state,
  selected,
  onSelect,
  compact = false,
  animate = false,
  preview = false,
}: {
  config: SimConfig;
  state: SimState;
  selected: number;
  onSelect: (index: number) => void;
  compact?: boolean;
  animate?: boolean;
  preview?: boolean;
}) {
  const factory = useFactory();
  const led = factory.productVisual === "led-bulb";
  const { width, height, positions, routes } = lineGeometry(
    config.machines.length,
    factory.layout,
    config.machines,
  );
  const uid = useId().replaceAll(":", "");
  const isActive = animate && state.seconds < config.durationMinutes * 60;
  const downTotals = useDownTotals(state.machines);
  const belts = useBeltActivity(config, state);
  return (
    <div
      className={`factory-viewport ${compact ? "compact" : ""} ${isActive ? "is-moving" : ""} ${preview ? "layout-preview" : ""} layout-${factory.layout ?? "linear"}`}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        data-layout={factory.layout ?? "linear"}
        role="group"
        aria-label={`${factory.product}: производствена линия с ${config.machines.length} етапа. Изберете машина за подробности.`}
      >
        <defs>
          <pattern
            id={`${uid}-floor`}
            width="42"
            height="22"
            patternUnits="userSpaceOnUse"
            patternTransform="skewX(-25)"
          >
            <path
              d="M42 0H0V22"
              fill="none"
              className="line-floor-grid"
              strokeWidth=".6"
            />
          </pattern>
          <linearGradient id={`${uid}-floorFade`} x2="0" y2="1">
            <stop className="line-floor-top" />
            <stop offset="1" className="line-floor-bottom" />
          </linearGradient>
          <filter id={`${uid}-glow`}>
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <rect width={width} height={height} fill={`url(#${uid}-floorFade)`} />
        <rect
          x="0"
          y="28"
          width={width}
          height={height - 50}
          fill={`url(#${uid}-floor)`}
        />
        {routes.map((points, i) => {
          const path = routePath(points);
          // A belt moves only while the machine before it still passes product on.
          const feeding = belts[i] ?? false;
          const beltMoving = isActive && feeding;
          return (
            <g
              key={i}
              data-testid="flow-connection"
              className={feeding ? undefined : "belt-stopped"}
            >
              <path
                d={path}
                fill="none"
                className="line-belt"
                strokeWidth="30"
                strokeLinejoin="round"
              />
              <path d={path} fill="none" className="line-belt-edge" strokeWidth="2" />
              <path
                d={path}
                fill="none"
                strokeWidth="1.5"
                strokeDasharray="4 12"
                className={`line-flow ${beltMoving ? "flow-path" : ""}`}
              />
              <text
                x={(points[0].x + points[1].x) / 2}
                y={points[0].y - 8}
                className="line-muted-text"
                fontSize="12"
                textAnchor="middle"
              >
                {points.length === 2 && points[1].x < points[0].x ? "‹" : "›"}
              </text>
              {(config.machines[i].transport?.lengthMeters ?? 0) > 0 && (
                <text
                  x={(points[0].x + points[points.length - 1].x) / 2}
                  y={points[0].y + 45}
                  textAnchor="middle"
                  className="line-muted-text"
                  fontSize="10"
                >
                  {number(config.machines[i].transport!.lengthMeters, 1)} м ·{" "}
                  {Math.ceil(
                    (config.machines[i].transport!.lengthMeters /
                      config.machines[i].transport!.speedMetersPerMinute) *
                      60,
                  )}{" "}
                  сек.
                </text>
              )}
              {feeding && [0, 1].map((j) => (
                <g
                  key={j}
                  transform={
                    !isActive
                      ? `translate(${points[0].x + ((points[1].x - points[0].x) * (j + 1)) / 3},${points[0].y})`
                      : undefined
                  }
                >
                  {isActive && (
                    <animateMotion
                      dur="4s"
                      repeatCount="indefinite"
                      path={path}
                      begin={`${-j * 2}s`}
                    />
                  )}
                  <g>
                    {led ? (
                      <LedBulb small />
                    ) : factory.productVisual === "part" ? (
                      <circle r="5" fill="#77a9ba" />
                    ) : (
                      <path
                        d="M-6 0L0 -3L7 0V6L0 9L-6 6Z"
                        fill="#b18c65"
                        stroke="#cbaa7a"
                        strokeWidth=".5"
                      />
                    )}
                  </g>
                </g>
              ))}
            </g>
          );
        })}
        {config.machines.map((m, i) => {
          const runtime = state.machines[i];
          const status = states[runtime.state];
          const { x, y } = positions[i];
          const left = downRemaining(runtime);
          return (
            <g
              key={m.id}
              role="button"
              tabIndex={0}
              aria-label={`${m.name}: ${status.label}`}
              onClick={() => onSelect(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(i);
                }
              }}
              className="machine-node"
              data-machine-id={m.id}
              data-order={i + 1}
              transform={`translate(${x},${y})`}
            >
              {selected === i && (
                <>
                  <ellipse
                    cx="0"
                    cy="17"
                    rx="61"
                    ry="31"
                    className="line-selection"
                    strokeDasharray="4 4"
                  />
                  <ellipse
                    cx="0"
                    cy="17"
                    rx="59"
                    ry="29"
                    className="line-selection-glow"
                    opacity=".2"
                    filter={`url(#${uid}-glow)`}
                  />
                </>
              )}
              <g
                className={
                  runtime.state === "breakdown"
                    ? "machine-body shaking"
                    : "machine-body"
                }
              >
                <Machine
                  index={i}
                  color={status.color}
                  visual={m.visual}
                  led={led}
                />
              </g>
              {runtime.state === "breakdown" && (
                <g className="machine-sparks" aria-hidden="true">
                  {SPARKS.map(([dx, dy], spark) => (
                    <circle
                      key={spark}
                      cx="0"
                      cy="-62"
                      r="2.2"
                      style={
                        {
                          "--dx": `${dx}px`,
                          "--dy": `${dy}px`,
                          animationDelay: `${spark * 0.13}s`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </g>
              )}
              {left === null ? (
                <text
                  y="-106"
                  className="line-faint-text"
                  fontSize="10"
                  textAnchor="middle"
                  fontFamily="Inter, sans-serif"
                >
                  {String(i + 1).padStart(2, "0")} / {m.id.toUpperCase()}
                </text>
              ) : (
                <g
                  className={`repair-badge ${runtime.state}`}
                  transform="translate(0,-110)"
                >
                  <title>
                    {runtime.state === "breakdown" ? "Ремонт" : "Поддръжка"}:
                    остават {formatCountdown(left)}
                  </title>
                  <rect x="-50" y="-12" width="100" height="24" rx="12" />
                  <circle cx="-35" r="6.5" className="repair-ring-track" />
                  <circle
                    cx="-35"
                    r="6.5"
                    className="repair-ring"
                    pathLength={1}
                    strokeDasharray={`${downProgress(left, downTotals[i])} 1`}
                    transform="rotate(-90 -35 0)"
                  />
                  <text
                    x="-22"
                    y="4"
                    fontSize="10.5"
                    fontFamily="Inter, sans-serif"
                  >
                    {runtime.state === "breakdown" ? "Ремонт" : "Сервиз"}{" "}
                    {formatCountdown(left)}
                  </text>
                </g>
              )}
              <text
                y="78"
                className={selected === i ? "line-name selected" : "line-name"}
                fontSize="13"
                fontWeight="500"
                textAnchor="middle"
                fontFamily="Inter, sans-serif"
              >
                {m.name}
              </text>
              <circle cx="-30" cy="97" r="2.5" fill={status.color} />
              <text
                x="-21"
                y="101"
                fill={status.color}
                fontSize="10"
                fontFamily="Inter, sans-serif"
              >
                {status.label}
              </text>
              {!compact && (
                <text
                  y="124"
                  className="line-faint-text"
                  fontSize="10"
                  textAnchor="middle"
                  fontFamily="Inter, sans-serif"
                >
                  {m.rate.toFixed(0)} бр./мин · {runtime.processed} бр.
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
