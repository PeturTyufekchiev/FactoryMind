import type { MachineVisual } from "../domain/simulation";
/** Schematic SVG symbols, not manufacturer-specific CAD or machine specifications. */
export function IndustrialMachine({
  kind,
  color,
}: {
  kind: MachineVisual;
  color: string;
}) {
  const steel = "#46677e",
    light = "#8caebd",
    dark = "#14293a";
  return (
    <g stroke={light} strokeWidth="1.5" strokeLinejoin="round">
      <path d="M-46 15L0 39L48 14L1 -10Z" fill={dark} />
      {kind === "conveyor" ? (
        <>
          <path d="M-46 -2L-18 -17L48 17L20 32Z" fill={steel} />
          {[-30, -14, 2, 18, 34].map((x, i) => (
            <path
              key={x}
              d={`M${x} ${-8 + i * 8}l22 -11`}
              stroke={light}
              strokeWidth="4"
            />
          ))}
          <path d="M-34 5v25m63 -6v22" />
          <path d="M-5 -12l16 -8 17 9v18L12 15 -5 6Z" fill={color} />
        </>
      ) : null}
      {kind === "tank" || kind === "mixer" || kind === "compressor" ? (
        <>
          <path d="M-30 -39v48c0 19 60 19 60 0v-48" fill={steel} />
          <ellipse cy="-39" rx="30" ry="13" fill={light} />
          <path d="M-23 18v18m46 -18v18" />
          {kind === "mixer" ? (
            <>
              <path d="M0 -39v-36m-14 0h28v-12h-28Z" fill={dark} />
              <path
                d="M-14 -14l28 10m-28 0l28 -10"
                stroke={color}
                strokeWidth="4"
              />
            </>
          ) : kind === "compressor" ? (
            <>
              <path d="M-20 -54v-15h40v18" fill={dark} />
              <circle cy="-18" r="10" fill={dark} />
              <path d="M0 -18l6 -5" stroke={color} />
            </>
          ) : (
            <>
              <path d="M10 -49v-21h12v25" fill={dark} />
              <path d="M-15 -29v30" stroke={color} strokeWidth="5" />
            </>
          )}
        </>
      ) : null}
      {kind === "cnc" ? (
        <>
          <path d="M-37 10v-66l38 -18 37 19v66L0 31Z" fill={steel} />
          <path d="M-27 -43l24 12v41l-24 -12Z" fill={dark} />
          <path d="M3 -33l25 -12v30L3 -2Z" fill={dark} />
          <path d="M10 -28l12 -6m-12 12l12 -6" stroke={color} />
          <path d="M-15 -40v20m-6 -3h13" stroke={light} strokeWidth="4" />
        </>
      ) : null}
      {kind === "press" ? (
        <>
          <path
            d="M-32 20v-84h12v74m40 1v-75h12v84M-32 -64h64v14h-64Z"
            fill={steel}
          />
          <path d="M-6 -50v27m-17 0h46v12h-46Zm-9 39h64v12h-64Z" fill={light} />
          <path d="M-15 3h30v12h-30Z" fill={color} />
        </>
      ) : null}
      {kind === "inspection" ? (
        <>
          <path d="M-35 10v-30l34 -17 37 18v30L0 29Z" fill={steel} />
          <path d="M-31 -26v-39h62v44" fill="none" strokeWidth="6" />
          <path d="M-12 -65v24h24v-24Z" fill={dark} />
          <circle cy="-44" r="6" fill={color} />
          <path d="M-18 -7L0 -16 19 -6 0 4Z" fill={color} />
          <path d="M0 -34v15" stroke={color} strokeDasharray="3 4" />
        </>
      ) : null}
      {kind === "palletizer" ? (
        <>
          <path d="M-35 14v-13l27 -14 27 14v13L-8 28Z" fill={steel} />
          <path d="M-10 0v-38l25 -25 12 10L4 -30v29" fill={light} />
          <circle cx="-4" cy="-36" r="8" fill={color} />
          <path d="M18 -59l26 13 -5 12 -26 -13Z" fill={steel} />
          <path d="M37 -36v16m-9 0h18" stroke={color} strokeWidth="5" />
          {[0, 1].map((i) => (
            <path
              key={i}
              d={`M20 ${17 - i * 16}l15 -7 15 7v13l-15 7 -15 -7Z`}
              fill={i ? color : steel}
            />
          ))}
        </>
      ) : null}
      <circle cx="-28" cy="22" r="3" fill={color} stroke="none" />
    </g>
  );
}
