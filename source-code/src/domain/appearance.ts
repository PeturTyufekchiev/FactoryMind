import { deviceStore } from "../lib/consent";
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
  const saved = deviceStore.getItem(key);
  if (saved !== null) return saved;
  const legacy = workspace
    ? deviceStore.getItem(appearanceKey(kind, owner))
    : null;
  if (legacy !== null) deviceStore.setItem(key, legacy);
  return legacy;
}
/** The look of anyone who has not picked one; the sign-in page wears it too. */
export const defaultDesign = "onyx";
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
  graphite: {
    background: "#16181c",
    surface: "#1f2228",
    sidebar: "#1a1d22",
    text: "#eceff3",
    accent: "#b8c4d6",
  },
  ruby: {
    background: "#1d0f12",
    surface: "#2c171b",
    sidebar: "#241216",
    text: "#fbe9ec",
    accent: "#ff8a9a",
  },
  neon: {
    background: "#0a0c0a",
    surface: "#141814",
    sidebar: "#0f120f",
    text: "#e9f5e6",
    accent: "#a6f04a",
  },
  lavender: {
    background: "#f3f0fa",
    surface: "#fdfcff",
    sidebar: "#e9e4f5",
    text: "#2c2340",
    accent: "#6a4fb0",
  },
  onyx: {
    background: "#1f1f21",
    surface: "#28282a",
    sidebar: "#232325",
    text: "#efe9df",
    accent: "#f5e8d3",
  },
  coral: {
    background: "#eeeeee",
    surface: "#ffffff",
    sidebar: "#e4e6ea",
    text: "#1d2433",
    accent: "#b83225",
  },
  petrol: {
    background: "#0f2230",
    surface: "#152e40",
    sidebar: "#12283a",
    text: "#e8f1f5",
    accent: "#ceff52",
  },
  ironwork: {
    background: "#f1ece3",
    surface: "#fbf8f2",
    sidebar: "#e8e1d4",
    text: "#18191a",
    accent: "#87482d",
  },
  stone: {
    background: "#f8f9f3",
    surface: "#ffffff",
    sidebar: "#eceee4",
    text: "#23261f",
    accent: "#4a7300",
  },
};
/** The other half of each palette, so every ready palette has a light and a dark version. */
export const paletteCounterparts: Record<string, Palette> = {
  forest: {
    background: "#eef6f1",
    surface: "#fbfffc",
    sidebar: "#e1eee6",
    text: "#12302a",
    accent: "#1d6b4a",
  },
  sand: {
    background: "#1f1a14",
    surface: "#2b241c",
    sidebar: "#251f18",
    text: "#f4ead8",
    accent: "#e0b47c",
  },
  ocean: {
    background: "#0d1d1e",
    surface: "#15292b",
    sidebar: "#112325",
    text: "#e2f4f2",
    accent: "#6fd3cf",
  },
  graphite: {
    background: "#f1f2f4",
    surface: "#ffffff",
    sidebar: "#e6e8ec",
    text: "#1d2129",
    accent: "#4a5568",
  },
  ruby: {
    background: "#fbf0f1",
    surface: "#fffafa",
    sidebar: "#f4e2e5",
    text: "#3a1219",
    accent: "#a3283f",
  },
  neon: {
    background: "#f2f7ef",
    surface: "#ffffff",
    sidebar: "#e6eee2",
    text: "#1a2418",
    accent: "#356b0f",
  },
  lavender: {
    background: "#16121f",
    surface: "#211b2e",
    sidebar: "#1b1626",
    text: "#efe9fb",
    accent: "#c3b0f5",
  },
  onyx: {
    background: "#f5e8d3",
    surface: "#fbf5ea",
    sidebar: "#efe0c6",
    text: "#28282a",
    accent: "#28282a",
  },
  coral: {
    background: "#101826",
    surface: "#18223a",
    sidebar: "#141d30",
    text: "#eef1f6",
    accent: "#ff5e4e",
  },
  petrol: {
    background: "#eef4f2",
    surface: "#ffffff",
    sidebar: "#e1ebea",
    text: "#152e40",
    accent: "#3f6b00",
  },
  ironwork: {
    background: "#18191a",
    surface: "#222325",
    sidebar: "#1d1e20",
    text: "#efe9df",
    accent: "#d98a62",
  },
  stone: {
    background: "#2f332e",
    surface: "#3a3f39",
    sidebar: "#343833",
    text: "#f3f5ec",
    accent: "#c6fe56",
  },
};
/** Palettes that were replaced: a saved old choice opens as its successor. */
const replacedDesigns: Record<string, string> = {
  amber: "onyx",
  midnight: "petrol",
  rose: "coral",
  copper: "ironwork",
  olive: "stone",
};
export function normalizeDesign(style: string) {
  return replacedDesigns[style] ?? style;
}
/** The version of a ready palette that matches the chosen light or dark theme. */
export function paletteFor(style: string, theme: string) {
  const own = palettes[style];
  if (!own) return undefined;
  const ownIsLight = luminance(own.background) > 0.4;
  return ownIsLight === (theme === "light") ? own : paletteCounterparts[style];
}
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
  "--good",
  "--warn",
  "--warn-fill",
  "--bad",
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
/**
 * What good, warning and bad look like on a dark and on a light ground; the same as in motion.css.
 * A palette of one's own may be dark under the light theme, so its colours decide and not the theme.
 */
const stateColors = {
  dark: { "--good": "#4fd08b", "--warn": "#f5b84b", "--warn-fill": "#f5b84b", "--bad": "#ff8f86" },
  light: { "--good": "#14693f", "--warn": "#7d5000", "--warn-fill": "#bf7600", "--bad": "#a8231b" },
};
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
    ...stateColors[luminance(p.text) < luminance(p.background) ? "light" : "dark"],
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
let lastDesign: [string, string?, string?] | null = null;
/** Applies the last design again, e.g. after the light/dark theme changed. */
export function reapplyDesign() {
  if (lastDesign) applyDesign(...lastDesign);
}
/**
 * The sign-in page always wears Onyx. Returns the way back to the look that was
 * there before; the look the person saved is never touched.
 */
export function showOnyx() {
  const root = document.documentElement,
    { theme, design } = root.dataset,
    names = [...paletteVariables, "color-scheme"],
    before = names.map((name) => root.style.getPropertyValue(name)),
    set = (name: string, value: string) => root.style.setProperty(name, value);
  root.dataset.theme = "dark";
  root.dataset.design = "onyx";
  Object.entries(paletteTokens(palettes.onyx)).forEach(([k, v]) => set(k, v));
  set("color-scheme", "dark");
  return () => {
    if (theme) root.dataset.theme = theme;
    else delete root.dataset.theme;
    if (design) root.dataset.design = design;
    else delete root.dataset.design;
    names.forEach((name, i) => set(name, before[i]));
  };
}
export function applyDesign(
  saved: string,
  owner?: string,
  workspace?: string,
) {
  const style = normalizeDesign(saved);
  lastDesign = [style, owner, workspace];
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
        ? paletteFor(style, root.dataset.theme ?? "dark")
        : undefined;
  if (p) {
    Object.entries(paletteTokens(p)).forEach(([k, v]) =>
      root.style.setProperty(k, v),
    );
    root.style.colorScheme = luminance(p.background) > 0.4 ? "light" : "dark";
  }
  cacheBootAppearance();
}
