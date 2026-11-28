import { validLogo, type BusinessLogo } from "../domain/branding";
export function BusinessAvatar({
  logo,
  className = "",
}: {
  logo: BusinessLogo;
  className?: string;
}) {
  if (logo.kind === "upload" && validLogo(logo))
    return (
      <span className={`business-avatar ${className}`}>
        <img src={logo.value} alt="Лого на фабриката" />
      </span>
    );
  const shape = logo.kind === "preset" ? logo.value : "robot";
  const colors = {
    robot: ["#c7eaf9", "#57bad9"],
    bulb: ["#fff0ab", "#edb94c"],
    brick: ["#ffd6c4", "#e8987b"],
    box: ["#e5d6fb", "#aa8bd5"],
    leaf: ["#d1f1d9", "#6dbf8d"],
    gear: ["#d4defb", "#8b9fe0"],
  };
  const [bg, accent] = colors[shape as keyof typeof colors] ?? colors.robot;
  return (
    <span className={`business-avatar ${className}`}>
      <svg viewBox="0 0 80 80" role="img" aria-label="Лого на фабриката">
        <rect width="80" height="80" rx="23" fill={bg} />
        <circle cx="66" cy="16" r="6" fill="white" opacity=".45" />
        {shape === "bulb" ? (
          <>
            <path
              d="M30 54c0-9-10-11-10-24a20 20 0 0 1 40 0c0 13-10 15-10 24Z"
              fill={accent}
            />
            <path d="M31 56h18v8H31z" rx="3" fill="#67788c" />
            <path
              d="m40 6 0-3M12 26l-5-2M68 26l5-2"
              stroke={accent}
              strokeWidth="3"
              strokeLinecap="round"
            />
          </>
        ) : shape === "brick" ? (
          <>
            <rect x="12" y="23" width="56" height="37" rx="10" fill={accent} />
            <path
              d="M13 36h54M28 24v12m24-12v12"
              stroke="#fff3"
              strokeWidth="3"
            />
          </>
        ) : shape === "box" ? (
          <>
            <path d="m13 28 27-12 27 12v32L40 70 13 60Z" fill={accent} />
            <path
              d="m13 28 27 12 27-12M40 40v30M29 21l26 12"
              fill="none"
              stroke="#fff7"
              strokeWidth="3"
            />
          </>
        ) : shape === "leaf" ? (
          <path d="M17 53C9 20 39 13 64 14c5 31-9 52-30 48Z" fill={accent} />
        ) : shape === "gear" ? (
          <>
            <path
              d="m33 12 14 0 3 9 9-2 9 12-6 8 6 8-9 12-9-2-3 10H33l-3-10-9 2-9-12 6-8-6-8 9-12 9 2Z"
              fill={accent}
            />
          </>
        ) : (
          <>
            <rect x="15" y="23" width="50" height="39" rx="13" fill={accent} />
            <path d="M40 23V14" stroke={accent} strokeWidth="4" />
            <circle cx="40" cy="12" r="5" fill={accent} />
            <rect x="9" y="35" width="6" height="14" rx="3" fill="#579bb8" />
            <rect x="65" y="35" width="6" height="14" rx="3" fill="#579bb8" />
          </>
        )}
        <ellipse cx="29" cy="41" rx="3" ry="4" fill="#26384a" />
        <ellipse cx="51" cy="41" rx="3" ry="4" fill="#26384a" />
        <circle cx="25" cy="48" r="4" fill="#f28b9a" opacity=".65" />
        <circle cx="55" cy="48" r="4" fill="#f28b9a" opacity=".65" />
        <path
          d="M35 49q5 6 10 0"
          fill="none"
          stroke="#26384a"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
