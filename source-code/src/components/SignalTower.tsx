/** The signal tower over a machine: one lamp at a time, so the brightest is the one that matters. */
export function SignalTower({ state }: { state: string }) {
  return (
    <svg className="signal-tower" viewBox="0 0 64 150" aria-hidden="true">
      <path className="tower-metal" d="M20 10q0-6 12-6t12 6v6H20z" />
      {["red", "amber", "green"].map((lamp, i) => (
        <g
          key={lamp}
          className={`tower-lamp ${lamp} ${lamp === state ? "lit" : ""}`}
          transform={`translate(0 ${16 + i * 32})`}
        >
          <rect className="lens" x="17" width="30" height="29" rx="3" />
          <rect className="light" x="17" width="30" height="29" rx="3" />
          <path className="ribs" d="M23 1v27M29 1v27M35 1v27M41 1v27" />
          <rect className="shine" x="20" y="3" width="4" height="23" rx="2" />
          <rect className="tower-metal" x="15" y="29" width="34" height="3" rx="1" />
        </g>
      ))}
      <path className="tower-metal" d="M28 112h8v24h-8z" />
      <path className="tower-metal" d="M14 136h36l4 10H10z" />
    </svg>
  );
}
