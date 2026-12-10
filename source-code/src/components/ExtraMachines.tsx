import type { ReactNode } from "react";

/**
 * Schematic isometric symbols for the machine catalog's newer types: glass
 * container making and general packaging and fabrication. They are drawings,
 * not manufacturer CAD or machine specifications.
 */
export const extraMachineKinds = [
  "furnace",
  "forming",
  "lehr",
  "silo",
  "filler",
  "labeler",
  "shrink",
  "wrapper",
  "injection",
  "welder",
  "paint",
  "saw",
] as const;
export type ExtraMachineKind = (typeof extraMachineKinds)[number];

const steel = "#46677e",
  steelSide = "#36536a",
  light = "#8caebd",
  dark = "#14293a",
  glow = "#f59e4b",
  hot = "#ffd28a";

/** Ground point (x, y) at height z, projected to the line's isometric view. */
function p(x: number, y: number, z = 0) {
  return `${((x - y) * 0.866).toFixed(1)} ${((x + y) * 0.5 - z + 14).toFixed(1)}`;
}

/** A box from (x0, y0, z0) to (x1, y1, z1): its top and two visible sides. */
function Prism({
  x0,
  y0,
  x1,
  y1,
  z0 = 0,
  z1,
  top = light,
  left = steel,
  right = steelSide,
  className,
}: {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z0?: number;
  z1: number;
  top?: string;
  left?: string;
  right?: string;
  className?: string;
}) {
  return (
    <g className={className}>
      <path
        d={`M${p(x0, y1, z0)}L${p(x1, y1, z0)}L${p(x1, y1, z1)}L${p(x0, y1, z1)}Z`}
        fill={left}
      />
      <path
        d={`M${p(x1, y0, z0)}L${p(x1, y1, z0)}L${p(x1, y1, z1)}L${p(x1, y0, z1)}Z`}
        fill={right}
      />
      <path
        d={`M${p(x0, y0, z1)}L${p(x1, y0, z1)}L${p(x1, y1, z1)}L${p(x0, y1, z1)}Z`}
        fill={top}
      />
    </g>
  );
}

/** An upright cylinder of radius r standing on (x, y) between two heights. */
function Cylinder({
  x,
  y,
  r,
  z0 = 0,
  z1,
  body = steel,
  top = light,
  className,
}: {
  x: number;
  y: number;
  r: number;
  z0?: number;
  z1: number;
  body?: string;
  top?: string;
  className?: string;
}) {
  const [cx, cyTop] = p(x, y, z1).split(" ").map(Number);
  const cyBottom = Number(p(x, y, z0).split(" ")[1]);
  const rx = r * 1.22,
    ry = r * 0.71;
  return (
    <g className={className}>
      <path
        d={`M${cx - rx} ${cyTop}V${cyBottom}A${rx} ${ry} 0 0 0 ${cx + rx} ${cyBottom}V${cyTop}Z`}
        fill={body}
      />
      <ellipse cx={cx} cy={cyTop} rx={rx} ry={ry} fill={top} />
    </g>
  );
}

function Light({ color }: { color: string }) {
  return <circle cx="-28" cy="22" r="3" fill={color} stroke="none" />;
}

const drawings: Record<ExtraMachineKind, (color: string) => ReactNode> = {
  furnace: (color) => (
    <>
      <Prism
        x0={-24}
        y0={-18}
        x1={24}
        y1={18}
        z1={28}
        top="#6b4c42"
        left="#4a3530"
        right="#3a2a27"
      />
      <path
        d={`M${p(-20, 18, 30)}Q${p(0, 18, 44)} ${p(20, 18, 30)}`}
        fill="none"
        stroke="#8c6a5d"
        strokeWidth="3"
      />
      <path
        d={`M${p(24, -6, 4)}L${p(24, 6, 4)}L${p(24, 6, 16)}L${p(24, -6, 16)}Z`}
        fill={glow}
        className="furnace"
      />
      <path
        d={`M${p(24, -3, 5)}L${p(24, 3, 5)}L${p(24, 3, 12)}L${p(24, -3, 12)}Z`}
        fill={hot}
        className="furnace"
      />
      <Cylinder x={-14} y={-10} r={4} z0={28} z1={72} top="#8c6a5d" body="#5b4038" />
      <path
        d={`M${p(-14, -10, 76)}q-6 -8 0 -16m9 10q-6 -8 0 -16`}
        className="steam"
        stroke="#c79b84"
        fill="none"
      />
      <Light color={color} />
    </>
  ),
  forming: (color) => (
    <>
      <Prism x0={-26} y0={-10} x1={26} y1={10} z1={14} />
      {[-22, -10, 2, 14].map((x) => (
        <Prism
          key={x}
          x0={x}
          y0={-6}
          x1={x + 9}
          y1={6}
          z0={14}
          z1={26}
          top="#5f7f93"
          left={dark}
          right="#0e1f2d"
        />
      ))}
      {[-24, 22].map((x) => (
        <Prism key={x} x0={x} y0={-2} x1={x + 3} y1={2} z0={14} z1={48} />
      ))}
      <Prism x0={-26} y0={-3} x1={26} y1={3} z0={46} z1={52} />
      <Cylinder x={0} y={0} r={5} z0={52} z1={66} top={light} body={steel} />
      <circle className="gob-drop" cx="0" cy={Number(p(0, 0, 44).split(" ")[1])} r="2.6" fill={hot} />
      <circle
        className="gob-drop second"
        cx="0"
        cy={Number(p(0, 0, 44).split(" ")[1])}
        r="2.2"
        fill={glow}
      />
      <Light color={color} />
    </>
  ),
  lehr: (color) => (
    <>
      <Prism x0={-28} y0={-9} x1={28} y1={9} z0={0} z1={4} top={dark} />
      <Prism x0={-22} y0={-10} x1={28} y1={10} z0={4} z1={22} />
      <path
        d={`M${p(28, -7, 5)}L${p(28, 7, 5)}L${p(28, 7, 18)}L${p(28, -7, 18)}Z`}
        fill="#7c3a22"
      />
      <path
        d={`M${p(28, -7, 5)}L${p(28, 7, 5)}L${p(28, 7, 11)}L${p(28, -7, 11)}Z`}
        fill={glow}
        className="furnace"
      />
      <path
        d={`M${p(-28, 0, 4)}L${p(-22, 0, 4)}`}
        stroke={light}
        strokeWidth="5"
        strokeDasharray="2 3"
        className="flow-path"
      />
      {[-26, -24].map((x, i) => (
        <path
          key={x}
          d={`M${p(x, i * 4 - 3, 4)}v-5h3v5`}
          fill="#bfe7f0"
          stroke="#e6fbff"
          strokeWidth="0.8"
          opacity="0.85"
        />
      ))}
      {[-8, 10].map((x) => (
        <Cylinder key={x} x={x} y={0} r={2.6} z0={22} z1={34} />
      ))}
      <Light color={color} />
    </>
  ),
  silo: (color) => (
    <>
      {[
        [-9, -9],
        [9, -9],
        [9, 9],
        [-9, 9],
      ].map(([x, y]) => (
        <path
          key={`${x}${y}`}
          d={`M${p(x, y, 0)}L${p(x * 0.8, y * 0.8, 22)}`}
          stroke={light}
          strokeWidth="2.5"
        />
      ))}
      <path
        d={`M${Number(p(0, 0).split(" ")[0]) - 15.9} ${Number(p(0, 0, 22).split(" ")[1])}L${p(0, 0, 8)}L${Number(p(0, 0).split(" ")[0]) + 15.9} ${Number(p(0, 0, 22).split(" ")[1])}Z`}
        fill={steelSide}
      />
      <Cylinder x={0} y={0} r={13} z0={22} z1={76} />
      <path
        d={`M${p(0, 0, 76)}v-8`}
        stroke={light}
        strokeWidth="3"
      />
      <path
        d={`M-12 ${Number(p(0, 0, 40).split(" ")[1])}h24`}
        stroke={color}
        strokeWidth="2"
        className="level-pulse"
      />
      <Light color={color} />
    </>
  ),
  filler: (color) => (
    <>
      <Prism x0={-22} y0={-22} x1={22} y1={22} z1={12} />
      <Cylinder x={0} y={0} r={17} z0={12} z1={16} body={dark} top="#5f7f93" />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <Cylinder
            key={i}
            x={Math.cos(a) * 13}
            y={Math.sin(a) * 13}
            r={2.4}
            z0={16}
            z1={25}
            body="#9fd7e4"
            top="#e6fbff"
            className={i % 2 ? "bottle-fill second" : "bottle-fill"}
          />
        );
      })}
      <Cylinder x={0} y={0} r={3} z0={16} z1={44} />
      <Cylinder x={0} y={0} r={10} z0={44} z1={56} />
      <Light color={color} />
    </>
  ),
  labeler: (color) => (
    <>
      <Prism x0={-26} y0={-6} x1={26} y1={6} z1={14} />
      <path
        d={`M${p(-26, 0, 15)}L${p(26, 0, 15)}`}
        stroke={dark}
        strokeWidth="6"
      />
      <path
        d={`M${p(-26, 0, 15)}L${p(26, 0, 15)}`}
        stroke={light}
        strokeWidth="1.5"
        strokeDasharray="3 4"
        className="flow-path"
      />
      <Prism x0={-6} y0={-20} x1={8} y1={-8} z1={36} />
      <g className="roll-spin">
        <circle
          cx={Number(p(8, -14, 26).split(" ")[0])}
          cy={Number(p(8, -14, 26).split(" ")[1])}
          r="8"
          fill="#f2f6f8"
          stroke={light}
        />
        <path
          d={`M${p(8, -14, 26)}m-7 0h14`}
          stroke={dark}
          strokeWidth="1.5"
        />
      </g>
      {[-18, 0, 18].map((x) => (
        <Cylinder key={x} x={x} y={0} r={2.6} z0={15} z1={25} body="#9fd7e4" top="#e6fbff" />
      ))}
      <path
        d={`M${p(0, 0, 18)}l0 4`}
        stroke={color}
        strokeWidth="4"
      />
      <Light color={color} />
    </>
  ),
  shrink: (color) => (
    <>
      <Prism x0={-28} y0={-8} x1={28} y1={8} z1={6} top={dark} />
      <Prism x0={-16} y0={-12} x1={16} y1={12} z0={6} z1={30} />
      <path
        d={`M${p(16, -8, 8)}L${p(16, 8, 8)}L${p(16, 8, 24)}L${p(16, -8, 24)}Z`}
        fill="#7c2f22"
      />
      {[-6, -2, 2, 6].map((y) => (
        <path
          key={y}
          d={`M${p(16, y, 24)}L${p(16, y, 9)}`}
          stroke="#e8a37a"
          strokeWidth="2"
          className="curtain"
        />
      ))}
      <path
        d={`M${p(-4, 0, 34)}q-6 -8 0 -16m9 10q-6 -8 0 -16`}
        className="steam"
        stroke="#d59b7f"
        fill="none"
      />
      <Light color={color} />
    </>
  ),
  wrapper: (color) => (
    <>
      <Cylinder x={0} y={0} r={20} z1={4} body={dark} top="#5f7f93" />
      <Prism x0={-10} y0={-10} x1={10} y1={10} z0={4} z1={8} top="#b08a5a" left="#8a6a44" right="#6f5536" />
      <Prism
        x0={-10}
        y0={-10}
        x1={10}
        y1={10}
        z0={8}
        z1={34}
        top={color}
        left="#2f6a7d"
        right="#24566a"
      />
      <path
        d={`M${p(-10, 10, 14)}L${p(10, 10, 14)}L${p(10, -10, 14)}M${p(-10, 10, 24)}L${p(10, 10, 24)}L${p(10, -10, 24)}`}
        stroke="#d8f3fa"
        strokeOpacity="0.6"
        fill="none"
      />
      <Prism x0={-26} y0={14} x1={-21} y1={19} z1={56} />
      <Prism
        x0={-24}
        y0={8}
        x1={-17}
        y1={14}
        z0={18}
        z1={26}
        top={hot}
        left="#c18a3a"
        right="#9c6f2e"
        className="carriage"
      />
      <Light color={color} />
    </>
  ),
  injection: (color) => (
    <>
      <Prism x0={-28} y0={-9} x1={28} y1={9} z1={14} />
      <Prism x0={8} y0={-11} x1={28} y1={11} z0={14} z1={36} />
      <Prism x0={2} y0={-8} x1={8} y1={8} z0={16} z1={32} top={color} left="#5d6f7c" right="#4b5c68" />
      <Prism x0={-24} y0={-3} x1={2} y1={3} z0={20} z1={26} top={light} left="#5a7387" right={steelSide} />
      <path
        d={`M${p(-16, 0, 28)}l-9 -18h18Z`}
        fill={steelSide}
        stroke={light}
        strokeWidth="1"
      />
      {[-20, -14, -8].map((x) => (
        <path
          key={x}
          d={`M${p(x, 3, 22)}v4`}
          stroke={glow}
          strokeWidth="2"
          className="furnace"
        />
      ))}
      <Light color={color} />
    </>
  ),
  welder: (color) => (
    <>
      <Prism x0={-26} y0={-26} x1={26} y1={26} z1={2} top="#20384b" />
      {[
        [-26, -26, 26, -26],
        [26, -26, 26, 26],
      ].map(([a, b, c, d]) => (
        <path
          key={`${a}${b}`}
          d={`M${p(a, b, 0)}L${p(c, d, 0)}L${p(c, d, 30)}L${p(a, b, 30)}Z`}
          fill="#f2bb6714"
          stroke="#f2bb67"
          strokeWidth="1.2"
        />
      ))}
      <Prism x0={-4} y0={-4} x1={10} y1={10} z0={2} z1={12} top="#5f7f93" />
      <Cylinder x={-12} y={-12} r={5} z0={2} z1={12} />
      <path
        d={`M${p(-12, -12, 12)}L${p(-12, -12, 34)}L${p(2, 2, 26)}L${p(3, 3, 16)}`}
        fill="none"
        stroke={light}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle
        className="weld-spark"
        cx={Number(p(3, 3, 13).split(" ")[0])}
        cy={Number(p(3, 3, 13).split(" ")[1])}
        r="4"
        fill={hot}
      />
      <Light color={color} />
    </>
  ),
  paint: (color) => (
    <>
      <Prism x0={-22} y0={-18} x1={22} y1={18} z1={44} top="#8fb2c1" left="#3d5b70" right="#2f4b5f" />
      <path
        d={`M${p(-12, 18, 6)}L${p(10, 18, 6)}L${p(10, 18, 34)}L${p(-12, 18, 34)}Z`}
        fill={dark}
        stroke={light}
      />
      <path
        d={`M${p(-8, 18, 12)}L${p(6, 18, 12)}L${p(6, 18, 28)}L${p(-8, 18, 28)}Z`}
        fill={color}
        opacity="0.35"
        className="mist"
      />
      {[-10, 8].map((x) => (
        <g key={x} className="roll-spin">
          <ellipse
            cx={Number(p(x, 0, 44).split(" ")[0])}
            cy={Number(p(x, 0, 44).split(" ")[1])}
            rx="7"
            ry="4"
            fill={dark}
            stroke={light}
          />
        </g>
      ))}
      <Light color={color} />
    </>
  ),
  saw: (color) => (
    <>
      <Prism x0={-26} y0={-14} x1={26} y1={14} z0={0} z1={20} />
      <Prism x0={-26} y0={-14} x1={26} y1={14} z0={20} z1={22} top="#a9c6d2" />
      <g className="roll-spin">
        <circle
          cx={Number(p(0, 0, 30).split(" ")[0])}
          cy={Number(p(0, 0, 30).split(" ")[1])}
          r="12"
          fill="#c9dbe3"
          stroke={dark}
          strokeWidth="2"
          strokeDasharray="2.5 2"
        />
        <circle
          cx={Number(p(0, 0, 30).split(" ")[0])}
          cy={Number(p(0, 0, 30).split(" ")[1])}
          r="3"
          fill={dark}
        />
      </g>
      <path
        d={`M${p(-20, 8, 22)}L${p(20, 8, 22)}`}
        stroke={color}
        strokeWidth="2"
      />
      <Light color={color} />
    </>
  ),
};

export function ExtraMachine({
  kind,
  color,
}: {
  kind: ExtraMachineKind;
  color: string;
}) {
  return (
    <g stroke="none" strokeLinejoin="round">
      <path d="M-46 15L0 39L48 14L1 -10Z" fill={dark} stroke={light} strokeWidth="1.5" />
      {drawings[kind](color)}
    </g>
  );
}

export function isExtraMachine(kind: string): kind is ExtraMachineKind {
  return (extraMachineKinds as readonly string[]).includes(kind);
}
