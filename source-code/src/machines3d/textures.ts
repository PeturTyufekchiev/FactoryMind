import * as THREE from "three";

/**
 * Seamless surfaces computed once at load, so there are no image files to fetch.
 * One tile covers one model unit; `Kit` lays the coordinates out in real size.
 */
const SIZE = 256;

/** Repeatable random numbers: the pictures must come out the same every time. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Field = (u: number, v: number) => number;

/** Smooth noise from 0 to 1 that repeats at the tile's edges. */
function noise(cellsU: number, cellsV: number, seed: number): Field {
  const next = random(seed);
  const grid = Float32Array.from({ length: cellsU * cellsV }, next);
  const at = (x: number, y: number) =>
    grid[(((y % cellsV) + cellsV) % cellsV) * cellsU + (((x % cellsU) + cellsU) % cellsU)];
  return (u, v) => {
    const x = u * cellsU,
      y = v * cellsV,
      x0 = Math.floor(x),
      y0 = Math.floor(y);
    const sx = (x - x0) ** 2 * (3 - 2 * (x - x0)),
      sy = (y - y0) ** 2 * (3 - 2 * (y - y0));
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx,
      low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return top + (low - top) * sy;
  };
}
/** Several sizes of noise on top of each other. */
function cloud(cells: number, seed: number, octaves = 4): Field {
  const layers = Array.from({ length: octaves }, (_, i) => noise(cells << i, cells << i, seed + i * 17));
  const total = 2 - 2 ** (1 - octaves);
  return (u, v) => layers.reduce((sum, layer, i) => sum + layer(u, v) / 2 ** i, 0) / total;
}

interface Look {
  /** Colour multiplier: a grey tone, or red, green and blue. */
  tone: (u: number, v: number) => number | [number, number, number];
  /** Roughness multiplier. */
  rough?: Field;
  /** Relief; `depth` says how strongly it catches the light. */
  height?: Field;
  depth?: number;
}

const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));

function texture(fill: (u: number, v: number) => [number, number, number], color = false) {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [r, g, b] = fill(x / SIZE, y / SIZE);
      data.set([byte(r), byte(g), byte(b), 255], (y * SIZE + x) * 4);
    }
  const made = new THREE.DataTexture(data, SIZE, SIZE);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 2;
  if (color) made.colorSpace = THREE.SRGBColorSpace;
  made.needsUpdate = true;
  return made;
}

function surface({ tone, rough, height: relief, depth = 1 }: Look) {
  const height = relief && table(relief);
  const step = 1 / SIZE;
  return {
    map: texture((u, v) => {
      const value = tone(u, v);
      return typeof value === "number" ? [value, value, value] : value;
    }, true),
    ...(rough && { roughnessMap: texture((u, v) => [1, rough(u, v), 1]) }),
    ...(height && {
      normalMap: texture((u, v) => {
        const dx = (height(u - step, v) - height(u + step, v)) * depth * 8,
          dy = (height(u, v - step) - height(u, v + step)) * depth * 8,
          length = Math.hypot(dx, dy, 1);
        return [dx / length / 2 + 0.5, dy / length / 2 + 0.5, 1 / length / 2 + 0.5];
      }),
    }),
  };
}

/** Works a field out once for every pixel; the surfaces below read each one many times. */
function table(field: Field): Field {
  const values = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < values.length; i++) values[i] = field((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE);
  const at = (t: number) => Math.round(t * SIZE) & (SIZE - 1);
  return (u, v) => values[at(v) * SIZE + at(u)];
}

const big = table(cloud(3, 11)),
  medium = table(cloud(8, 23)),
  fine = table(cloud(32, 37, 3)),
  streak = table(noise(3, 128, 41)),
  streakFine = table(noise(6, 256, 43)),
  drip = table(noise(40, 3, 47));

/** Powder-coated sheet: nearly even, a little dust and faint run marks. */
export const paintSurface = surface({
  tone: (u, v) => 0.9 + 0.1 * big(u, v) - 0.07 * Math.max(0, drip(u, v) - 0.62) - 0.03 * fine(u, v),
  rough: (u, v) => 0.7 + 0.3 * medium(u, v),
  height: fine,
  depth: 0.05,
});
/** Brushed or turned steel, lines along u. */
export const steelSurface = surface({
  tone: (u, v) => 0.9 + 0.05 * streak(u, v) + 0.05 * streakFine(u, v),
  rough: (u, v) => 0.6 + 0.25 * streak(u, v) + 0.15 * big(u, v),
  height: streakFine,
  depth: 0.02,
});
export const concreteSurface = surface({
  tone: (u, v) => 0.72 + 0.24 * big(u, v) + 0.1 * (fine(u, v) - 0.5) - (fine(v, u) > 0.7 ? 0.05 : 0),
  rough: (u, v) => 0.8 + 0.2 * medium(u, v),
  height: (u, v) => fine(u, v),
  depth: 0.18,
});
export const rubberSurface = surface({
  tone: (u, v) => 0.8 + 0.2 * medium(u, v),
  rough: (u, v) => 0.85 + 0.15 * fine(u, v),
  height: fine,
  depth: 0.12,
});

const ROWS = 10,
  COLUMNS = 4;
const brickTone = Float32Array.from({ length: ROWS * COLUMNS }, random(5));
const mortar = (u: number, v: number) => {
  const row = Math.floor(v * ROWS),
    x = (u * COLUMNS + (row % 2) * 0.5) % 1,
    y = (v * ROWS) % 1;
  return Math.min(x * 2.5, (1 - x) * 2.5, y, 1 - y);
};
/** Red brick with mortar joints; every brick is fired a little differently. */
export const brickSurface = surface({
  tone: (u, v) => {
    const row = Math.floor(v * ROWS),
      column = Math.floor((u * COLUMNS + (row % 2) * 0.5) % COLUMNS);
    if (mortar(u, v) < 0.09) {
      const g = 0.6 + 0.12 * fine(u, v);
      return [g, g * 0.94, g * 0.86];
    }
    const t = 0.68 + 0.34 * brickTone[row * COLUMNS + column] - 0.16 * fine(u, v);
    return [0.76 * t, 0.4 * t, 0.29 * t];
  },
  height: (u, v) => Math.min(1, mortar(u, v) / 0.14) + 0.25 * fine(u, v),
  depth: 0.28,
});
export const woodSurface = surface({
  tone: (u, v) => {
    const ring = 0.5 + 0.5 * Math.sin((v * 9 + big(u, v) * 1.4) * Math.PI * 2);
    const t = 0.8 + 0.12 * ring + 0.1 * (streak(u, v) - 0.5);
    return [t, t * 0.97, t * 0.92];
  },
  rough: (u, v) => 0.8 + 0.2 * streak(u, v),
  height: streak,
  depth: 0.12,
});
export const cartonSurface = surface({
  tone: (u, v) => 0.88 + 0.09 * medium(u, v) + 0.03 * Math.sin(u * 56 * Math.PI),
  height: (u, v) => 0.5 + 0.5 * Math.sin(u * 56 * Math.PI) + fine(u, v) * 0.5,
  depth: 0.03,
});
export const roughSurface = surface({
  tone: (u, v) => 0.72 + 0.3 * medium(u, v),
  height: medium,
  depth: 0.5,
});
/** Embers: bright cracks in darker coal, for hot openings and melts. */
export const emberSurface = texture((u, v) => {
  const heat = 0.55 + 0.9 * (cloudHeat(u, v) - 0.35);
  return [Math.min(1, 0.72 + heat * 0.5), Math.max(0.06, heat * 0.52), Math.max(0.01, (heat - 0.6) * 0.4)];
}, true);
function cloudHeat(u: number, v: number) {
  return 0.6 * medium(u, v) + 0.4 * big(v, u);
}
/** Circuit tracks between solder pads. */
export const boardSurface = surface({
  tone: (u, v) => {
    const x = (u * 12) % 1,
      y = (v * 12) % 1,
      pick = noisePick(Math.floor(u * 12), Math.floor(v * 12));
    const track = pick < 0.45 ? Math.abs(x - 0.5) < 0.1 : pick < 0.8 && Math.abs(y - 0.5) < 0.1;
    const pad = Math.hypot(x - 0.5, y - 0.5) < 0.2 && pick > 0.55;
    return pad ? [1, 0.86, 0.55] : track ? [0.55, 0.95, 0.7] : [0.5, 0.68, 0.58];
  },
});
function noisePick(x: number, y: number) {
  return random(x * 71 + y * 131 + 3)();
}
export const hazardSurface = texture((u, v) => {
  const stripe = ((u + v) * 5) % 1 < 0.5,
    worn = 0.85 + 0.15 * medium(u, v);
  return stripe ? [0.93 * worn, 0.66 * worn, 0.1] : [0.09, 0.09, 0.09];
}, true);
/** An operator screen: title bar, a curve, bars and a few figures. Fills the part once. */
export const screenSurface = texture((u, v) => {
  const edge = Math.min(u, 1 - u, v, 1 - v);
  if (edge < 0.05) return [0.02, 0.05, 0.07];
  if (v > 0.82) return [0.16, 0.5, 0.6];
  if (v > 0.42 && u < 0.62) {
    const curve = 0.6 + 0.1 * Math.sin(u * 19) + 0.05 * Math.sin(u * 43);
    if (Math.abs(v - curve) < 0.022) return [0.4, 1, 0.75];
    return (u * 10) % 1 < 0.06 || (v * 10) % 1 < 0.06 ? [0.07, 0.2, 0.26] : [0.03, 0.12, 0.17];
  }
  if (u >= 0.66 && v > 0.42) return (v * 12) % 1 < 0.45 && u < 0.72 + 0.2 * noisePick(1, Math.floor(v * 12)) ? [0.85, 0.95, 1] : [0.03, 0.12, 0.17];
  const bar = Math.floor(u * 9);
  return (u * 9) % 1 > 0.25 && v < 0.1 + 0.26 * noisePick(bar, 9) ? (bar === 6 ? [1, 0.7, 0.25] : [0.25, 0.75, 0.9]) : [0.03, 0.12, 0.17];
}, true);
/** A soft round spot for steam, glow and mist. */
export const puffTexture = (() => {
  const data = new Uint8Array(64 * 64 * 4);
  const lumps = cloud(4, 77, 3);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const r = Math.hypot(x - 31.5, y - 31.5) / 31.5;
      const a = Math.max(0, 1 - r) ** 1.4 * (0.65 + 0.7 * lumps(x / 64, y / 64));
      data.set([255, 255, 255, byte(a)], (y * 64 + x) * 4);
    }
  const made = new THREE.DataTexture(data, 64, 64);
  made.magFilter = made.minFilter = THREE.LinearFilter;
  made.needsUpdate = true;
  return made;
})();
