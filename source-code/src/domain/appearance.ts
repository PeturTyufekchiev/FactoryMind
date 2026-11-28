import { cacheBootAppearance } from "../lib/boot-appearance";
export function appearanceKey(
  kind: string,
  owner?: string,
  workspace?: string,
) {
  return `factorymind.${kind}.${owner ?? "reference"}${workspace ? "." + workspace : ""}`;
}
export function readAppearance(
  kind: string,
  owner?: string,
  workspace?: string,
) {
  const key = appearanceKey(kind, owner, workspace);
  const saved = localStorage.getItem(key);
  if (saved !== null) return saved;
  const legacy = workspace
    ? localStorage.getItem(appearanceKey(kind, owner))
    : null;
  if (legacy !== null) localStorage.setItem(key, legacy);
  return legacy;
}
export interface Palette {
  background: string;
  surface: string;
  sidebar: string;
  text: string;
  accent: string;
}
export const palettes: Record<string, Palette> = {
  forest: {
    background: "#0c1c19",
    surface: "#142e27",
    sidebar: "#10231f",
    text: "#e5f7ec",
    accent: "#8be1b4",
  },
  copper: {
    background: "#241711",
    surface: "#35241c",
    sidebar: "#2b1c15",
    text: "#fff1df",
    accent: "#ffbd82",
  },
  rose: {
    background: "#251723",
    surface: "#362333",
    sidebar: "#2c1c28",
    text: "#ffeaf7",
    accent: "#ffafd7",
  },
  sand: {
    background: "#f2e9da",
    surface: "#fff9ee",
    sidebar: "#e8dcc8",
    text: "#382d22",
    accent: "#815023",
  },
  ocean: {
    background: "#e7f3f2",
    surface: "#f6fffd",
    sidebar: "#d9ece8",
    text: "#163e3d",
    accent: "#176c70",
  },
};
export const defaultPalette = palettes.forest;
export const paletteVariables = [
  "--bg",
  "--surface",
  "--surface2",
  "--surface3",
  "--sidebar",
  "--border",
  "--text",
  "--muted",
  "--faint",
  "--cyan",
  "--theme-wash",
  "--theme-button",
  "--green",
  "--amber",
] as const;
export function validHex(value: unknown): value is string {
  return typeof value === "string" && /^#[a-f\d]{6}$/i.test(value);
}
function luminance(hex: string) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)!
    .map((c) => {
      const s = parseInt(c, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function paletteError(p: Palette) {
  if (
    !p ||
    !["background", "surface", "sidebar", "text", "accent"].every((k) =>
      validHex(p[k as keyof Palette]),
    )
  )
    return "Въведете валидни цветове във формат #RRGGBB.";
  if (
    [p.background, p.surface, p.sidebar].some(
      (bg) => contrast(bg, p.text) < 4.5,
    )
  )
    return "Текстът трябва да има контраст поне 4.5:1 спрямо фона, картите и менюто.";
  if (
    [p.background, p.surface, p.sidebar].some(
      (bg) => contrast(bg, p.accent) < 4.5,
    )
  )
    return "Акцентът трябва да има контраст поне 4.5:1 спрямо фона, картите и менюто.";
  return "";
}
export function paletteTokens(p: Palette) {
  const button =
    contrast(p.accent, "#101010") >= contrast(p.accent, "#ffffff")
      ? "#101010"
      : "#ffffff";
  return {
    "--bg": p.background,
    "--surface": p.surface,
    "--surface2": p.surface,
    "--surface3": p.sidebar,
    "--sidebar": p.sidebar,
    "--border": p.accent + "55",
    "--text": p.text,
    "--muted": p.text,
    "--faint": p.text,
    "--cyan": p.accent,
    "--theme-wash": p.accent + "18",
    "--theme-button": button,
    "--green": p.accent,
    "--amber": p.text,
  };
}
export function readCustomPalette(owner?: string, workspace?: string): Palette {
  try {
    const p = JSON.parse(
      readAppearance("palette", owner, workspace) ?? "null",
    ) as Palette;
    return !paletteError(p) ? p : { ...defaultPalette };
  } catch {
    return { ...defaultPalette };
  }
}
export function applyDesign(style: string, owner?: string, workspace?: string) {
  const root = document.documentElement;
  paletteVariables.forEach((v) => root.style.removeProperty(v));
  root.style.removeProperty("color-scheme");
  const supported = [
    "command",
    "studio",
    "precision",
    ...Object.keys(palettes),
    "custom",
  ];
  root.dataset.design = supported.includes(style) ? style : "command";
  const p =
    style === "custom"
      ? readCustomPalette(owner, workspace)
      : Object.hasOwn(palettes, style)
        ? palettes[style]
        : undefined;
  if (p) {
    Object.entries(paletteTokens(p)).forEach(([k, v]) =>
      root.style.setProperty(k, v),
    );
    root.style.colorScheme = luminance(p.background) > 0.4 ? "light" : "dark";
  }
  cacheBootAppearance();
}
