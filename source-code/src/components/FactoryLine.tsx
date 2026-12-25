import { MachinePicture } from "./MachineModel";
import { prefersReducedMotion } from "../lib/motion";
import { number } from "./ui";
import { useId, useRef, type CSSProperties } from "react";
import { lineGeometry, routePath, visualOf } from "../domain/layout";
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
} from "../domain/simulation";
import {
  beltActivity,
  machineFeeds,
  type BeltMemory,
} from "../domain/belt-activity";
import { useFactory } from "../lib/factory-context";
import { LedBulb } from "./LedBulb";
export const states: Record<MachineState, { label: string; color: string }> = {
  running: { label: "Работи", color: "#43d7b0" },
  idle: { label: "В покой", color: "#7f91a8" },
  warning: { label: "Почти пълен буфер", color: "#f2bb67" },
  breakdown: { label: "Авария", color: "#fb7185" },
  maintenance: { label: "Поддръжка", color: "#a78bfa" },
  blocked: { label: "Блокирана", color: "#f59e0b" },
  starved: { label: "Изчаква материал", color: "#7f91a8" },
};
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

/** Which belts carry product and which machines work now; remembers the last render's counts. */
export function useBeltActivity(config: SimConfig, state: SimState) {
  const memory = useRef<BeltMemory | null>(null);
  const next = beltActivity(
    memory.current,
    state,
    config.machines.map((m) => m.rate),
  );
  memory.current = next.memory;
  return next;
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
  const machinesMove = isActive && !prefersReducedMotion();
  const downTotals = useDownTotals(state.machines);
  const { active: belts, working } = useBeltActivity(config, state);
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
              aria-hidden="true"
              className={feeding ? undefined : "belt-stopped"}
            >
              {/* Shadow, steel frame with its front side, rubber, seams that show it moving. */}
              <g fill="none" strokeLinejoin="round">
                <path d={path} className="line-belt-shadow" strokeWidth="32" transform="translate(2,11)" />
                <path d={path} className="line-belt-side" strokeWidth="28" transform="translate(0,6)" />
                <path d={path} className="line-belt-edge" strokeWidth="28" />
                <path d={path} className="line-belt" strokeWidth="22" />
              </g>
              <path
                d={path}
                fill="none"
                strokeWidth="22"
                strokeDasharray="1.5 14.5"
                className={`line-flow ${beltMoving ? "flow-path" : ""}`}
              />
              <text
                x={(points[0].x + points[1].x) / 2}
                y={points[0].y - 19}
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
                      <>
                        <path d="M-6 -4V3A6 3 0 0 0 6 3V-4Z" fill="#8b979d" />
                        <path d="M-6 -4V3A6 3 0 0 0 -2 5.8V-4Z" fill="#c3ccd0" />
                        <ellipse cy="-4" rx="6" ry="3" fill="#dde3e6" />
                        <ellipse cy="-4" rx="2.4" ry="1.2" fill="#3b444a" />
                      </>
                    ) : (
                      <>
                        <path d="M-8 -5L0 -1V8L-8 4Z" fill="#b98d5c" />
                        <path d="M8 -5L0 -1V8L8 4Z" fill="#8f6a42" />
                        <path d="M0 -9L8 -5L0 -1L-8 -5Z" fill="#d8b283" />
                        <path d="M-5 -6.5L3 -2.5L5 -3.5L-3 -7.5Z" fill="#efe6d3" />
                      </>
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
                <MachinePicture
                  visual={visualOf(m, i)}
                  color={status.color}
                  running={machinesMove && working[i]}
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
                  {String(i + 1).padStart(2, "0")}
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
                  <rect x="-55" y="-12" width="110" height="24" rx="12" />
                  <circle cx="-41" r="6.5" className="repair-ring-track" />
                  <circle
                    cx="-41"
                    r="6.5"
                    className="repair-ring"
                    pathLength={1}
                    strokeDasharray={`${downProgress(left, downTotals[i])} 1`}
                    transform="rotate(-90 -41 0)"
                  />
                  <text
                    x="-28"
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
              {/* Under the name, not beside it: a long state must not lie over the belt on the right. */}
              <text
                y="101"
                className="line-name"
                fontSize="10"
                textAnchor="middle"
                fontFamily="Inter, sans-serif"
              >
                <tspan className="line-state" style={{ "--state": status.color } as CSSProperties}>● </tspan>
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
