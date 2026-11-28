export function LedBulb({ small = false }: { small?: boolean }) {
  return (
    <g transform={small ? "scale(.36)" : "scale(1)"} strokeLinejoin="round">
      <path
        d="M-8 4L-4 1H6L10 5V20L5 25H-4L-8 20Z"
        fill="#6e8d9e"
        stroke="#adc9d2"
      />
      <path
        d="M-10 6H12M-10 11H12M-10 16H12"
        stroke="#1b3547"
        strokeWidth="2"
      />
      <path d="M-3 0V-22L1 -27L6 -22V1" fill="#b8d4dc" stroke="#deedf0" />
      <path d="M-2 -17H5V-7H-2Z" fill="#ffe7a1" stroke="#f5c566" />
      <path d="M-3 25V30M5 25V30" stroke="#e5c579" strokeWidth="3" />
    </g>
  );
}
export function LedMachine({ kind, color }: { kind: string; color: string }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M-48 20L0 43L50 18L2 -6Z" fill="#0b1729" stroke="#2b4960" />
      <path
        d="M-35 7V-23L-3 -39L34 -21V10L2 28Z"
        fill="#28495e"
        stroke="#7797ab"
      />
      <path d="M-35 -23L2 -5L34 -21L-3 -39Z" fill="#547c8f" />
      <path d="M2 -5V28L34 10V-21Z" fill="#345c73" />
      {kind === "pcb" && (
        <>
          <path
            d="M-27 -22L1 -36L26 -23L-1 -9Z"
            fill="#194f44"
            stroke="#6bd6aa"
          />
          <path
            d="M-17 -23L1 -32L16 -24M-12 -17L7 -26M-2 -14L15 -22"
            fill="none"
            stroke="#6fa995"
          />
          {[-14, 0, 12].map((x, i) => (
            <path
              key={i}
              d={`M${x} ${-24 + i * 2}l5 -3l5 3l-5 3Z`}
              fill="#152733"
              stroke="#d3b36a"
            />
          ))}
          <path
            d="M-32 -24V-67L-8 -80L29 -60V-21"
            fill="none"
            stroke="#8cb7c8"
            strokeWidth="5"
          />
          <path
            d="M-8 -80V-38L29 -21"
            fill="none"
            stroke="#46697f"
            strokeWidth="4"
          />
          <path d="M6 -64V-38" stroke={color} strokeWidth="4" />
          <circle cx="6" cy="-36" r="3" fill="#f3cc78" />
        </>
      )}
      {kind === "led" && (
        <>
          <path
            d="M-32 -25V-70L-13 -80L30 -60V-23"
            fill="none"
            stroke="#8fb9cb"
            strokeWidth="5"
          />
          <path
            d="M-13 -80V-37L30 -16"
            fill="none"
            stroke="#4b6f84"
            strokeWidth="4"
          />
          <path
            d="M-12 -57L8 -47L18 -53"
            fill="none"
            stroke="#e0bd7e"
            strokeWidth="8"
          />
          <path d="M8 -47V-29" stroke="#c7dce3" strokeWidth="5" />
          <path
            d="M-16 -22L0 -30L17 -22L0 -13Z"
            fill="#174b42"
            stroke="#68c5a4"
          />
          <path
            d="M-5 -24L1 -27L7 -24L1 -20Z"
            fill="#ffe7a1"
            stroke="#efd586"
          />
          <path d="M-7 -34L-10 -38M14 -31L18 -35" stroke={color} />
        </>
      )}
      {kind === "driver" && (
        <>
          <path
            d="M-19 -24L-19 -55L2 -66L22 -55V-24L2 -14Z"
            fill="#24394f"
            stroke="#88a7b7"
          />
          <path d="M-19 -55L2 -45L22 -55L2 -66Z" fill="#547389" />
          <path
            d="M-9 -43L0 -48L11 -42V-25L1 -20L-9 -26Z"
            fill="#102736"
            stroke="#6d9bae"
          />
          <path
            d="M-3 -39V-28M2 -41V-26M7 -38V-27"
            stroke="#d7ae68"
            strokeWidth="2"
          />
          <path
            d="M-30 -10L-24 -16L-8 -8L-13 -3Z"
            fill="#2c7b63"
            stroke="#7ecbab"
          />
          <path
            d="M22 -45L36 -52V-71"
            fill="none"
            stroke={color}
            strokeWidth="2"
          />
          <circle cx="36" cy="-74" r="4" fill={color} />
        </>
      )}
      {kind === "housing" && (
        <>
          <path
            d="M-29 -25V-66L-12 -74L24 -57V-17"
            fill="none"
            stroke="#9abcca"
            strokeWidth="6"
          />
          <path d="M-12 -74V-34" stroke="#537b92" strokeWidth="4" />
          <path d="M5 -57V-35" stroke="#c0d8e0" strokeWidth="9" />
          <path
            d="M-6 -21L2 -25L13 -19V-4L3 1L-6 -4Z"
            fill="#92adbb"
            stroke="#c2d7df"
          />
          <path
            d="M-4 -16L11 -9M-4 -11L11 -4"
            stroke="#38596d"
            strokeWidth="2"
          />
          <g transform="translate(-17,-8) scale(.45)">
            <LedBulb />
          </g>
        </>
      )}
      {kind === "tester" && (
        <>
          <path
            d="M-36 -22V-65L-3 -82L35 -63V-20"
            fill="#203d54"
            stroke="#7a9eaf"
          />
          <path d="M-36 -65L1 -46L35 -63L-3 -82Z" fill="#496a82" />
          <path
            d="M-28 -56L-1 -42V-14L-28 -28Z"
            fill="#0b2034"
            stroke="#77a4bd"
          />
          <g transform="translate(-12,-26) scale(.55)">
            <LedBulb />
          </g>
          <path
            d="M-11 -40L-25 -46M-10 -38L-25 -37M-9 -35L-20 -27"
            stroke="#ffe8a9"
            opacity=".8"
          />
          <path
            d="M11 -47L27 -55V-34L11 -26Z"
            fill="#17374e"
            stroke="#81a8bd"
          />
          <path
            d="M15 -41L18 -36L24 -46"
            fill="none"
            stroke={color}
            strokeWidth="2"
          />
          <path d="M-31 -21L1 -5L34 -22" stroke="#a69bea" strokeWidth="2" />
        </>
      )}
      {kind === "packaging" && (
        <>
          <path
            d="M-23 -24V-53L0 -65L24 -52V-23L0 -11Z"
            fill="#355d73"
            stroke="#8eb2c5"
          />
          <path d="M-23 -53L0 -41L24 -52L0 -65Z" fill="#7698ab" />
          <path
            d="M-13 -20L0 -27L15 -20V0L1 7L-13 0Z"
            fill="#446784"
            stroke="#a6bac6"
          />
          <path d="M-13 -20L1 -13L15 -20L0 -27Z" fill="#91a6b6" />
          <path d="M-8 -9L-3 -6V-14L2 -11V-2L-8 -7Z" fill="#d4eff3" />
          <path
            d="M-28 -31V-71L-13 -79L31 -56V-17"
            fill="none"
            stroke="#94bac9"
            strokeWidth="4"
          />
          <path d="M8 -58V-36" stroke={color} strokeWidth="3" />
        </>
      )}
      <circle cx="-28" cy="13" r="3" fill={color} />
      <path d="M11 9L26 2" stroke={color} strokeWidth="2" opacity=".65" />
    </g>
  );
}
