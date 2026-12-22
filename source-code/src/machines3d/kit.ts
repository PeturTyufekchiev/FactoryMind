import * as THREE from "three";
import type { MachineVisual } from "../domain/simulation";
import * as look3d from "./textures";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** Every animation repeats after this many seconds, so a recorded loop has no seam. */
export const LOOP_SECONDS = 4;
/** Side of the square plate every machine stands on; heights stay under 3.6. */
export const PLATE = 2.4;

/** Painted sheet, cast parts and other solid surfaces. Vertex colours carry wear and grime. */
const solid = (
  color: string,
  roughness: number,
  metalness = 0,
  look: Partial<THREE.MeshStandardMaterialParameters> = look3d.paintSurface,
) => new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, ...look });
const light = (color: string, power = 1, map: THREE.Texture | null = null) =>
  new THREE.MeshStandardMaterial({
    color: "#000000",
    emissive: map ? "#ffffff" : color,
    emissiveMap: map,
    emissiveIntensity: power,
    roughness: 0.6,
  });
const clear = (color: string, opacity: number, roughness = 0.06) =>
  new THREE.MeshStandardMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    roughness,
    metalness: 0,
    envMapIntensity: 2.2,
  });

export const mat = {
  plate: solid("#8d9499", 0.95, 0, look3d.concreteSurface),
  shell: solid("#dfe0db", 0.5),
  body: solid("#4b7690", 0.48),
  deep: solid("#435663", 0.55),
  dark: solid("#34383b", 0.85, 0, look3d.rubberSurface),
  steel: solid("#dfe3e5", 0.46, 0.75, look3d.steelSurface),
  yellow: solid("#dd9a24", 0.45),
  teal: solid("#2f8d83", 0.45),
  copper: solid("#d78f62", 0.42, 0.75, look3d.steelSurface),
  brick: solid("#ffffff", 0.95, 0, look3d.brickSurface),
  clay: solid("#b4714e", 0.95, 0, look3d.roughSurface),
  carton: solid("#b98d5c", 0.92, 0, look3d.cartonSurface),
  wood: solid("#c79a63", 0.8, 0, look3d.woodSurface),
  paper: solid("#efece2", 0.9),
  board: solid("#3fa57c", 0.5, 0.1, look3d.boardSurface),
  red: solid("#b43a2c", 0.42),
  stone: solid("#96948f", 0.95, 0, look3d.roughSurface),
  hazard: solid("#ffffff", 0.6, 0, { map: look3d.hazardSurface }),
  hot: light("#ff5a14", 1.25, look3d.emberSurface),
  glow: light("#ffb340", 1.35),
  green: light("#3ddc97", 1),
  screen: light("#39c6d8", 1.05, look3d.screenSurface),
  spark: light("#fff0b8", 1.8),
  beam: new THREE.MeshBasicMaterial({ color: "#ff5a4a", transparent: true, opacity: 0.8 }),
  glass: clear("#a5c6c8", 0.24),
  liquid: solid("#3c93bd", 0.18, 0, {}),
  brew: clear("#3a94bd", 0.28),
  halo: clear("#ffd98a", 0.3, 1),
  amber: clear("#d98a20", 0.25, 0.3),
  scan: clear("#8ff0ff", 0.14, 1),
} as const;
export type Mat = THREE.Material;
type Axis = "x" | "y" | "z";
type V3 = [number, number, number];

/** Painted parts big enough to be made of bolted panels. */
const panelled = new Set<Mat>([mat.shell, mat.body, mat.deep, mat.yellow, mat.teal, mat.red]);

/** Lays textures out in real size and darkens a part towards its foot, where dirt collects. */
function finish(geometry: THREE.BufferGeometry, m: Mat, edges: boolean, upright: boolean) {
  const { position, normal, uv } = geometry.attributes;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const size = max.clone().sub(min);
  const fill = m === mat.screen;
  const shade = new Float32Array(position.count * 3);
  const from = (axis: Axis, i: number) => position[`get${axis.toUpperCase() as "X"}`](i) - min[axis];
  for (let i = 0; i < position.count; i++) {
    const n = { x: Math.abs(normal.getX(i)), y: Math.abs(normal.getY(i)), z: Math.abs(normal.getZ(i)) };
    if (edges) {
      const [a, b]: [Axis, Axis] = n.y >= n.x && n.y >= n.z ? ["x", "z"] : n.x > n.z ? ["z", "y"] : ["x", "y"];
      uv.setXY(i, from(a, i) / (fill ? size[a] : 1), from(b, i) / (fill ? size[b] : 1));
    }
    const up = upright && size.y > 0.12 ? from("y", i) / size.y : 1;
    // Rounded edges lose their paint first and catch the light.
    const worn = edges && Math.max(n.x, n.y, n.z) < 0.98 ? 1.16 : 1;
    const value = (0.8 + 0.2 * Math.min(1, up * 1.4)) * worn;
    shade.set([value, value, value], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(shade, 3));
}
/** Stretches the 0-1 coordinates of a round shape to its real size. */
function scaleUv(geometry: THREE.BufferGeometry, u: number, v: number, from = 0, to = Infinity) {
  const { uv } = geometry.attributes;
  for (let i = from; i < Math.min(to, uv.count); i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}
export type Models = Partial<Record<MachineVisual, (k: Kit) => void>>;

/** Building blocks for one machine. `y` is always the bottom of a part. */
export class Kit {
  constructor(
    readonly root: THREE.Object3D,
    readonly ticks: ((phase: number) => void)[] = [],
  ) {}

  /** Runs on every frame; phase goes 0→1 once per loop. */
  anim(tick: (phase: number) => void) {
    this.ticks.push(tick);
  }

  add<T extends THREE.Object3D>(object: T, x = 0, y = 0, z = 0) {
    object.position.set(x, y, z);
    this.root.add(object);
    return object;
  }

  /** A nested part with its own origin, for things that turn or travel. */
  part(x = 0, y = 0, z = 0) {
    return new Kit(this.add(new THREE.Group(), x, y, z), this.ticks);
  }

  mesh(geometry: THREE.BufferGeometry, m: Mat, x: number, y: number, z: number, edges = false, upright = true) {
    finish(geometry, m, edges, upright);
    const mesh = new THREE.Mesh(geometry, m);
    mesh.castShadow = !m.transparent;
    mesh.receiveShadow = !m.transparent;
    return this.add(mesh, x, y, z);
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat, round = 0.035) {
    const r = Math.min(round, w / 2.1, h / 2.1, d / 2.1);
    // Edges too fine to see stay sharp: a round box costs up to 25 times the triangles.
    const shape =
      r < 0.018 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, r > 0.045 ? 2 : 1, r);
    const mesh = this.mesh(shape, m, x, y + h / 2, z, true);
    // Softly rounded covers are pressed in one piece.
    if (panelled.has(m) && r < 0.07) this.plates(mesh, w, h, d);
    return mesh;
  }

  /** Panel joints and bolts on the sides of a large painted box. They belong to the box and move with it. */
  private plates(box: THREE.Mesh, w: number, h: number, d: number) {
    const on = new Kit(box, this.ticks);
    const face = (across: number, put: (a: number, y: number, wide: number, high: number, m: Mat) => void) => {
      if (across < 0.42 || h < 0.34) return;
      const inset = 0.055,
        columns = Math.max(1, Math.round(across / 0.75)),
        cell = across / columns;
      for (let c = 0; c < columns; c++) {
        const mid = -across / 2 + cell * (c + 0.5),
          wide = cell - inset * 2,
          high = h - inset * 2;
        for (const s of [-1, 1]) {
          put(mid, (s * high) / 2, wide, 0.011, mat.dark);
          put(mid + (s * wide) / 2, 0, 0.011, high, mat.dark);
          for (const t of [-1, 1]) put(mid + s * (wide / 2 - 0.045), t * (high / 2 - 0.045), 0.026, 0.026, mat.steel);
        }
      }
    };
    face(w, (a, y, wide, high, m) => on.chip(wide, high, 0.006, a, y, d / 2 + 0.001, m));
    face(d, (a, y, wide, high, m) => on.chip(0.006, high, wide, w / 2 + 0.001, y, a, m));
  }

  /** A sharp-edged detail centred on its point; cheap enough to use by the dozen. */
  chip(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat) {
    const mesh = this.mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, true);
    mesh.castShadow = false;
    return mesh;
  }

  /** A cylinder or cone. Lying ones (axis x or z) are centred on x, and `y` is their axis height. */
  cyl(
    r: number,
    h: number,
    x: number,
    y: number,
    z: number,
    m: Mat,
    { axis = "y" as Axis, top = r, sides = Math.max(r, top) < 0.06 ? 12 : Math.max(r, top) < 0.14 ? 20 : 32 } = {},
  ) {
    const shape = new THREE.CylinderGeometry(top, r, h, sides);
    const wall = (sides + 1) * 2;
    scaleUv(shape, Math.max(1, Math.round(2 * Math.PI * r)), h, 0, wall);
    scaleUv(shape, r * 2, r * 2, wall);
    const mesh = this.mesh(
      shape,
      m,
      x,
      axis === "y" ? y + h / 2 : y,
      z,
      false,
      axis === "y",
    );
    if (axis === "x") mesh.rotation.z = -Math.PI / 2;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  ball(r: number, x: number, y: number, z: number, m: Mat) {
    const detail = r < 0.08 ? 8 : r < 0.25 ? 14 : 24;
    const shape = new THREE.SphereGeometry(r, detail, detail * 0.7);
    scaleUv(shape, Math.max(1, Math.round(2 * Math.PI * r)), Math.PI * r);
    return this.mesh(shape, m, x, y, z);
  }

  ring(r: number, tube: number, x: number, y: number, z: number, m: Mat, axis: Axis = "y") {
    const shape = new THREE.TorusGeometry(r, tube, tube < 0.03 ? 6 : 8, r < 0.2 ? 24 : 40);
    scaleUv(shape, 2 * Math.PI * r, 2 * Math.PI * tube);
    const mesh = this.mesh(shape, m, x, y, z);
    if (axis === "y") mesh.rotation.x = Math.PI / 2;
    if (axis === "x") mesh.rotation.y = Math.PI / 2;
    return mesh;
  }

  /** A pipe or cable through the given points. */
  pipe(points: V3[], r: number, m: Mat, bend = 0.12) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    const v = points.map((p) => new THREE.Vector3(...p));
    let from = v[0];
    for (let i = 1; i < v.length; i++) {
      if (i === v.length - 1) {
        path.add(new THREE.LineCurve3(from, v[i]));
        break;
      }
      const cut = Math.min(bend, v[i].distanceTo(v[i - 1]) / 2, v[i].distanceTo(v[i + 1]) / 2);
      const before = v[i].clone().lerp(v[i - 1], cut / v[i].distanceTo(v[i - 1]));
      const after = v[i].clone().lerp(v[i + 1], cut / v[i].distanceTo(v[i + 1]));
      path.add(new THREE.LineCurve3(from, before));
      path.add(new THREE.QuadraticBezierCurve3(before, v[i], after));
      from = after;
    }
    return this.mesh(
      new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, points.length * 8, r, r < 0.04 ? 6 : 10),
      m,
      0,
      0,
      0,
    );
  }

  /** Whole turns per loop only, or the recorded loop would jump. */
  spin(object: THREE.Object3D, turns: number, axis: Axis = "y") {
    const start = object.rotation[axis];
    this.anim((p) => (object.rotation[axis] = start + p * turns * Math.PI * 2));
  }

  /** A belt conveyor along x: rubber over end drums in a steel frame. The surface is at height y. */
  belt(length: number, y: number, z = 0, width = 0.5, x = 0) {
    const drum = Math.min(0.055, y / 3);
    this.box(length - drum * 2, 0.022, width, x, y - 0.022, z, mat.dark, 0.008);
    this.box(length - drum * 2, 0.018, width, x, y - drum * 2, z, mat.dark, 0.006);
    for (const end of [-1, 1])
      this.cyl(drum, width, x + end * (length / 2 - drum), y - drum, z, mat.dark, { axis: "z", sides: 20 });
    for (const side of [-1, 1]) {
      const at = z + side * (width / 2 + 0.022);
      this.box(length - 0.03, 0.12, 0.036, x, y - 0.115, at, mat.steel, 0.01);
      for (let i = 0; i < Math.round(length / 0.28); i++)
        this.chip(0.028, 0.028, 0.01, x - length / 2 + 0.16 + i * 0.28, y - 0.055, at + side * 0.02, mat.dark);
    }
    if (y <= 0.3) return;
    for (const end of [-1, 1]) {
      const at = x + end * (length / 2 - 0.2);
      for (const side of [-1, 1]) {
        this.box(0.055, y - 0.1, 0.055, at, 0, z + side * (width / 2 + 0.01), mat.deep, 0.01);
        this.cyl(0.055, 0.025, at, 0, z + side * (width / 2 + 0.01), mat.dark, { sides: 14 });
      }
      this.box(0.04, 0.04, width, at, y * 0.35, z, mat.deep, 0.01);
    }
  }

  /** Items that travel from one point to another, evenly spaced, `steps` places per loop. */
  flow(count: number, from: V3, to: V3, make: (item: Kit, index: number) => void, steps = 1) {
    for (let i = 0; i < count; i++) {
      const item = this.part();
      make(item, i);
      this.anim((p) => {
        const at = (i + p * steps) / count % 1;
        item.root.position.set(
          from[0] + (to[0] - from[0]) * at,
          from[1] + (to[1] - from[1]) * at,
          from[2] + (to[2] - from[2]) * at,
        );
        // Grow in and shrink out at the ends instead of popping.
        item.root.scale.setScalar(Math.max(0.001, Math.min(1, at * 12, (1 - at) * 12)));
      });
    }
  }

  /** A soft spot that always faces the viewer. Its opacity is its own, so it can fade. */
  puff(x: number, y: number, z: number, size: number, color: string, opacity: number) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: look3d.puffTexture, color, opacity, depthWrite: false }),
    );
    sprite.scale.setScalar(size);
    return this.add(sprite, x, y, z);
  }

  steam(x: number, y: number, z: number, size = 0.16, color = "#e9eef0") {
    for (let i = 0; i < 9; i++) {
      const puff = this.puff(x, y, z, size, color, 0);
      puff.material.rotation = i * 1.9;
      this.anim((p) => {
        const at = (p + i / 9) % 1;
        puff.position.set(x + at * at * 0.22 + Math.sin(at * 6 + i * 2) * 0.05, y + at * 0.85, z - at * at * 0.1);
        puff.scale.setScalar(size * (1.3 + at * 3.4));
        puff.material.opacity = 0.42 * Math.min(1, at * 7) * (1 - at) ** 1.3;
      });
    }
  }

  /** Light spilling from something hot. */
  shine(x: number, y: number, z: number, size: number, color = "#ff8a3c", opacity = 0.5) {
    const spot = this.puff(x, y, z, size, color, opacity);
    this.anim((p) => (spot.material.opacity = opacity * (0.75 + 0.25 * swing(p, 5))));
  }

  sparks(x: number, y: number, z: number, active: (phase: number) => boolean = () => true) {
    const core = this.ball(0.035, x, y, z, mat.spark);
    const flare = this.puff(x, y, z, 0.5, "#bfe0ff", 0.7);
    const bits = Array.from({ length: 10 }, () => this.ball(0.013, x, y, z, mat.spark));
    this.anim((p) => {
      const on = active(p);
      core.visible = flare.visible = on;
      flare.scale.setScalar(0.35 + 0.25 * Math.abs(Math.sin(p * Math.PI * 20)));
      core.scale.setScalar(0.8 + 0.5 * Math.abs(Math.sin(p * Math.PI * 24)));
      bits.forEach((bit, i) => {
        const at = (p * 8 + i / 10) % 1,
          a = i * 2.4;
        bit.visible = on;
        bit.position.set(
          x + Math.cos(a) * at * 0.35,
          y + at * 0.45 - at * at * 0.5,
          z + Math.sin(a) * at * 0.35,
        );
      });
    });
  }

  /** An operator stand facing +z: post, tilted screen, buttons and an emergency stop. */
  panel(x: number, z: number, height = 1) {
    this.box(0.26, 0.035, 0.24, x, 0, z, mat.deep, 0.012);
    this.box(0.085, height - 0.38, 0.075, x, 0.03, z - 0.02, mat.steel, 0.015);
    const desk = this.part(x, height - 0.2, z);
    desk.box(0.36, 0.42, 0.11, 0, -0.21, 0, mat.deep, 0.02);
    desk.chip(0.31, 0.24, 0.012, 0, 0.065, 0.056, mat.dark);
    desk.chip(0.28, 0.21, 0.012, 0, 0.065, 0.06, mat.screen);
    for (const [i, m] of [mat.green, mat.shell, mat.yellow].entries())
      desk.cyl(0.018, 0.02, -0.115 + i * 0.058, -0.125, 0.062, m, { axis: "z", sides: 12 });
    desk.chip(0.075, 0.075, 0.008, 0.105, -0.125, 0.057, mat.yellow);
    desk.cyl(0.028, 0.035, 0.105, -0.125, 0.075, mat.red, { axis: "z", sides: 16 });
    desk.root.rotation.x = -0.22;
  }

  /** An electric motor: ribbed housing, end shield, terminal box and feet. Along y it hangs shaft down. */
  motor(length: number, r: number, x: number, y: number, z: number, m: Mat = mat.body, axis: Axis = "x") {
    const on = this.part(x, y, z);
    if (axis === "z") on.root.rotation.y = -Math.PI / 2;
    if (axis === "y") on.root.rotation.z = -Math.PI / 2;
    on.cyl(r * 0.88, length * 0.78, -length * 0.06, 0, 0, m, { axis: "x", sides: 28 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rib = on.chip(length * 0.62, r * 0.2, 0.012, -length * 0.06, Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92, m);
      rib.rotation.x = a;
    }
    on.cyl(r * 0.98, length * 0.16, -length * 0.42, 0, 0, mat.dark, { axis: "x", sides: 28 });
    on.cyl(r * 0.95, length * 0.08, length * 0.36, 0, 0, m, { axis: "x", sides: 28 });
    on.cyl(r * 0.2, length * 0.2, length * 0.48, 0, 0, mat.steel, { axis: "x", sides: 14 });
    on.box(length * 0.3, r * 0.5, r * 0.9, -length * 0.05, r * 0.8, 0, m, 0.012);
    if (axis === "y") return;
    for (const s of [-1, 1]) on.box(length * 0.5, r * 0.2, r * 0.36, -length * 0.06, -r * 1.12, s * r * 0.7, mat.dark, 0.008);
  }

  /** Ventilation slots on a +z (default) or +x face. */
  vents(count: number, w: number, x: number, y: number, z: number, axis: "x" | "z" = "z") {
    for (let i = 0; i < count; i++)
      if (axis === "z") this.chip(w, 0.02, 0.012, x, y + i * 0.05, z, mat.dark);
      else this.chip(0.012, 0.02, w, x, y + i * 0.05, z, mat.dark);
  }

  /** A door handle and hinges on a +z face. */
  door(w: number, h: number, x: number, y: number, z: number) {
    for (const s of [-1, 1]) {
      this.chip(0.012, h, 0.01, x + (s * w) / 2, y + h / 2, z, mat.dark);
      this.chip(w, 0.012, 0.01, x, y + h / 2 + (s * h) / 2, z, mat.dark);
      this.chip(0.045, 0.08, 0.025, x - w / 2 + 0.02, y + h / 2 + s * h * 0.32, z + 0.006, mat.steel);
    }
    this.box(0.03, 0.16, 0.035, x + w / 2 - 0.06, y + h / 2 - 0.08, z + 0.015, mat.dark, 0.01);
  }

  /** Signal tower: red, amber and green on a pole. */
  tower(x: number, y: number, z: number) {
    this.cyl(0.018, 0.22, x, y, z, mat.steel, { sides: 10 });
    for (const [i, m] of [mat.green, mat.yellow, mat.red].entries()) {
      this.cyl(0.045, 0.075, x, y + 0.2 + i * 0.085, z, m, { sides: 18 });
      this.cyl(0.047, 0.012, x, y + 0.272 + i * 0.085, z, mat.dark, { sides: 18 });
    }
  }

  /** A ladder on a wall that faces +x. */
  ladder(x: number, z: number, from: number, to: number) {
    for (const s of [-1, 1]) this.box(0.035, to - from, 0.035, x, from, z + s * 0.14, mat.yellow, 0.008);
    for (let y = from + 0.12; y < to; y += 0.17) this.cyl(0.013, 0.28, x, y, z, mat.steel, { axis: "z", sides: 8 });
  }

  /** Bolts on a circle facing the given axis, on a flange of their own if asked. */
  bolts(count: number, r: number, x: number, y: number, z: number, axis: Axis = "y", flange = false) {
    if (flange) this.cyl(r + 0.035, 0.03, x, y - 0.03, z, mat.steel, { sides: 48 });
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2,
        c = Math.cos(a) * r,
        s = Math.sin(a) * r;
      const [dx, dy, dz] = axis === "y" ? [c, 0, s] : axis === "x" ? [0, c, s] : [c, s, 0];
      const head = this.cyl(0.02, 0.022, x + dx, y + dy - (axis === "y" ? 0.011 : 0), z + dz, mat.steel, { axis, sides: 6 });
      head.castShadow = false;
    }
  }
}

/** Back-and-forth motion: 0→1→0 `times` per loop, eased. */
export const swing = (p: number, times = 1) => (1 - Math.cos(p * times * Math.PI * 2)) / 2;
/** Moves through the keys [phase, value], eased between them. */
export function keys(p: number, list: [number, number][]) {
  for (let i = 1; i < list.length; i++) {
    const [t0, a] = list[i - 1],
      [t1, b] = list[i];
    if (p <= t1) {
      const at = Math.max(0, (p - t0) / (t1 - t0));
      return a + (b - a) * (at * at * (3 - 2 * at));
    }
  }
  return list[list.length - 1][1];
}
