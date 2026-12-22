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
