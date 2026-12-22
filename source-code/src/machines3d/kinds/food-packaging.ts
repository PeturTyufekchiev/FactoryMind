import { Kit, keys, mat, swing, type Mat, type Models } from "../kit";

/** A bottle standing on y = 0. */
export function bottle(k: Kit, x = 0, z = 0, { cap = true, full = true, label = false } = {}) {
  k.cyl(0.1, 0.42, x, 0, z, mat.glass, { sides: 20 });
  k.cyl(0.1, 0.14, x, 0.42, z, mat.glass, { top: 0.045, sides: 20 });
  if (full) k.cyl(0.085, 0.38, x, 0.01, z, mat.liquid, { sides: 20 });
  if (cap) k.cyl(0.055, 0.06, x, 0.55, z, mat.teal, { sides: 16 });
  if (label) k.cyl(0.104, 0.17, x, 0.12, z, mat.yellow, { sides: 20 });
}
/** A shrink-wrapped six-pack. */
function pack(k: Kit) {
  for (const x of [-0.11, 0.11]) for (const z of [-0.22, 0, 0.22]) bottle(k, x, z);
}
const cartons = (k: Kit, y: number, m: Mat = mat.carton) => {
  for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) k.box(0.47, 0.32, 0.47, x, y, z, m, 0.02);
};

/** Food, drinks, filling and packing. */
export const foodAndPackaging = {
  filler(k) {
    k.bolts(18, 0.64, 0, 2.42, -0.1, "y", true);
    k.tower(0.9, 0.55, -0.7);
    k.box(2.1, 0.55, 1.5, 0, 0, -0.1, mat.shell);
    k.box(2.12, 0.12, 1.52, 0, 0.1, -0.1, mat.body);
    k.cyl(0.78, 0.08, 0, 0.55, -0.1, mat.steel, { sides: 48 });
    // Carousel: eight bottles fill while they go round.
    const ring = k.part(0, 0.63, -0.1);
    k.spin(ring.root, 1);
    ring.cyl(0.16, 1.05, 0, 0, 0, mat.steel);
    ring.cyl(0.74, 0.1, 0, 0.98, 0, mat.body, { sides: 48 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2,
        x = Math.cos(a) * 0.6,
        z = Math.sin(a) * 0.6;
      ring.cyl(0.1, 0.42, x, 0, z, mat.glass, { sides: 20 });
      ring.cyl(0.1, 0.14, x, 0.42, z, mat.glass, { top: 0.045, sides: 20 });
      const fill = ring.cyl(0.085, 0.4, x, 0.01, z, mat.liquid, { sides: 20 });
      const nozzle = ring.cyl(0.035, 0.34, x, 0.66, z, mat.steel, { sides: 12 });
      ring.cyl(0.06, 0.1, x, 0.88, z, mat.teal, { sides: 16 });
      k.anim((p) => {
        // Turn position: 0 at the infeed, 1 when the bottle leaves.
        const at = (p + 1 - i / 8 + 0.2) % 1;
        const level = Math.max(0.02, Math.min(1, (at - 0.12) / 0.6));
        fill.scale.y = level;
        fill.position.y = 0.01 + 0.2 * level;
        nozzle.position.y = 0.83 - 0.1 * (at > 0.08 && at < 0.78 ? 1 : 0);
      });
    }
    // Product tank above.
    k.cyl(0.62, 0.62, 0, 1.78, -0.1, mat.steel, { sides: 48 });
    k.cyl(0.62, 0.16, 0, 2.4, -0.1, mat.steel, { top: 0.2, sides: 48 });
    k.ring(0.63, 0.03, 0, 2.08, -0.1, mat.teal);
    k.pipe([[0, 2.5, -0.1], [0, 2.8, -0.1], [-0.9, 2.8, -0.75], [-0.9, 0.5, -0.75]], 0.055, mat.steel);
    // Bottles leave on the front belt.
    k.belt(2.3, 0.45, 0.92, 0.3);
    k.flow(5, [-1.1, 0.45, 0.92], [1.1, 0.45, 0.92], (item) => {
      item.cyl(0.1, 0.42, 0, 0, 0, mat.glass, { sides: 20 });
      item.cyl(0.1, 0.14, 0, 0.42, 0, mat.glass, { top: 0.045, sides: 20 });
      item.cyl(0.085, 0.38, 0, 0.01, 0, mat.liquid, { sides: 20 });
      item.cyl(0.055, 0.06, 0, 0.55, 0, mat.teal, { sides: 16 });
    }, 2);
  },

  labeler(k) {
    k.tower(-0.5, 1.16, -0.85);
    k.vents(5, 0.4, -0.1, 0.2, -0.447);
    k.belt(2.3, 0.6, 0.15, 0.36);
    k.flow(3, [-1.1, 0.6, 0.15], [0, 0.6, 0.15], (item) => bottle(item), 3);
    k.flow(3, [0, 0.6, 0.15], [1.1, 0.6, 0.15], (item) => bottle(item, 0, 0, { label: true }), 3);
    k.box(0.9, 1.1, 0.5, -0.1, 0, -0.7, mat.shell);
    k.box(1.1, 0.06, 0.62, -0.1, 1.1, -0.62, mat.body);
    const roll = k.part(-0.35, 1.24, -0.6);
    roll.cyl(0.36, 0.2, 0, -0.06, 0, mat.paper, { sides: 40 });
    roll.cyl(0.08, 0.26, 0, -0.08, 0, mat.dark);
    for (let i = 0; i < 4; i++) roll.box(0.12, 0.02, 0.1, Math.cos(i * 1.57) * 0.22, 0.14, Math.sin(i * 1.57) * 0.22, mat.yellow, 0.005);
    k.spin(roll.root, 1);
    k.cyl(0.07, 0.36, 0.3, 1.14, -0.42, mat.steel);
    k.box(0.5, 0.18, 0.015, 0.02, 1.2, -0.27, mat.paper, 0.005);
    const pad = k.box(0.22, 0.22, 0.16, 0, 0.72, -0.2, mat.yellow);
    k.box(0.1, 0.1, 0.4, 0, 0.78, -0.4, mat.steel);
    k.anim((p) => (pad.position.z = -0.22 + 0.13 * swing(p, 3)));
    k.panel(0.75, -0.7, 1.35);
  },

  shrink(k) {
    k.shine(0.62, 0.75, 0, 0.8, "#ff8a3c", 0.35);
    k.vents(4, 0.4, -0.5, 0.6, 0.552);
    k.tower(0.35, 1.42, 0.35);
    k.belt(2.36, 0.5, 0, 0.8);
    k.box(1.2, 0.95, 1.1, -0.1, 0.42, 0, mat.shell, 0.05);
    k.box(1.24, 0.12, 1.14, -0.1, 1.3, 0, mat.yellow);
    k.box(0.04, 0.72, 0.8, 0.49, 0.5, 0, mat.dark, 0.01);
    k.box(0.03, 0.5, 0.7, 0.5, 0.55, 0, mat.hot, 0.01);
    // Heat curtain sways as packs pass.
    for (let i = 0; i < 6; i++) {
      const strip = k.part(0.54, 1.22, -0.33 + i * 0.132);
      strip.box(0.02, 0.68, 0.12, 0, -0.68, 0, mat.glass, 0.005);
      k.anim((p) => (strip.root.rotation.z = 0.1 + 0.28 * swing(p + i * 0.03, 2)));
    }
    k.flow(3, [-1.05, 0.5, 0], [1, 0.5, 0], pack);
    k.cyl(0.12, 0.35, -0.35, 1.42, -0.25, mat.steel);
    k.steam(-0.35, 1.8, -0.25, 0.12);
    k.box(0.36, 0.3, 0.03, -0.1, 0.8, 0.56, mat.body);
    k.box(0.2, 0.14, 0.03, -0.1, 0.9, 0.58, mat.screen, 0.01);
  },

  wrapper(k) {
    k.bolts(20, 0.88, 0.12, 0.13, 0.12);
    k.motor(0.36, 0.11, -0.85, 2.52, -0.85, mat.deep);
    k.cyl(0.92, 0.12, 0.12, 0, 0.12, mat.deep, { sides: 48 });
    const table = k.part(0.12, 0.12, 0.12);
    table.cyl(0.84, 0.05, 0, 0, 0, mat.steel, { sides: 48 });
    table.box(1.04, 0.12, 1.04, 0, 0.05, 0, mat.wood, 0.01);
    for (const y of [0.17, 0.5, 0.83]) cartons(table, y);
    const film = table.box(1.07, 1, 1.07, 0, 0.17, 0, mat.glass, 0.04);
    k.spin(table.root, 3);
    k.box(0.3, 2.3, 0.3, -0.85, 0, -0.85, mat.body);
    k.box(0.44, 0.1, 0.44, -0.85, 2.3, -0.85, mat.yellow);
    const carriage = k.part(-0.62, 0.3, -0.62);
    carriage.box(0.26, 0.4, 0.26, -0.02, 0, -0.02, mat.yellow);
    carriage.cyl(0.11, 0.42, 0.22, 0, 0, mat.glass);
    carriage.cyl(0.04, 0.5, 0.22, -0.04, 0, mat.dark);
    k.anim((p) => {
      const up = swing(p);
      carriage.root.position.y = 0.25 + 0.75 * up;
      film.scale.y = Math.max(0.08, up);
      film.position.y = 0.17 + 0.5 * film.scale.y;
    });
    k.panel(-0.85, 0.9, 1.15);
  },

  packaging(k) {
    k.chip(0.626, 0.06, 1.206, 0, 1.49, 0, mat.hazard);
    k.motor(0.4, 0.12, 0.65, 0.3, 0.5, mat.deep);
    k.belt(2.36, 0.5, 0, 0.7);
    const flaps = (item: Kit, open: boolean) => {
      item.box(0.46, 0.34, 0.5, 0, 0, 0, mat.carton, 0.015);
      if (open)
        for (const s of [-1, 1]) {
          const flap = item.part(0, 0.34, s * 0.25);
          flap.box(0.44, 0.015, 0.22, 0, 0, s * 0.1, mat.carton, 0.004);
          flap.root.rotation.x = -s * 0.7;
        }
      else item.box(0.47, 0.012, 0.09, 0, 0.335, 0, mat.paper, 0.003);
    };
    k.flow(2, [-1, 0.5, 0], [0, 0.5, 0], (item) => flaps(item, true), 2);
    k.flow(2, [0, 0.5, 0], [1, 0.5, 0], (item) => flaps(item, false), 2);
    for (const z of [-0.52, 0.52]) k.box(0.5, 1.55, 0.14, 0, 0, z, mat.body);
    k.box(0.62, 0.3, 1.2, 0, 1.45, 0, mat.yellow, 0.06);
    const head = k.box(0.4, 0.3, 0.42, 0, 0.95, 0, mat.deep);
    k.box(0.12, 0.4, 0.12, 0, 1.15, 0, mat.steel);
    k.anim((p) => (head.position.y = 1.12 - 0.08 * swing(p, 2)));
    const tape = k.part(0, 1.95, 0);
    tape.cyl(0.24, 0.12, 0, 0, 0, mat.wood, { axis: "z" });
    tape.cyl(0.1, 0.14, 0, 0, 0, mat.dark, { axis: "z" });
    tape.box(0.05, 0.16, 0.13, 0, 0.09, 0, mat.dark, 0.01);
    k.spin(tape.root, -1, "z");
    k.panel(-0.75, 0.9, 1.15);
  },

  palletizer(k) {
    k.motor(0.42, 0.12, 0.7, 2.54, -0.95, mat.body);
    for (const [x, z] of [[-0.35, -0.95], [1.1, -0.95], [-0.35, 1.1]]) k.chip(0.24, 0.02, 0.24, x, 0.01, z, mat.steel);
    k.chip(0.136, 0.4, 0.136, -0.35, 0.4, 1.1, mat.hazard);
    k.box(1.1, 0.12, 1.1, 0.4, 0, 0.35, mat.wood, 0.01);
    const load = k.part(0.4, 0.12, 0.35);
    cartons(load, 0);
    cartons(load, 0.33);
    // The gantry sets down one more layer.
    for (const [x, z] of [[-0.35, -0.95], [1.1, -0.95], [-0.35, 1.1]]) k.box(0.13, 2.3, 0.13, x, 0, z, mat.body);
    k.box(1.6, 0.16, 0.16, 0.38, 2.25, -0.95, mat.yellow);
    k.box(0.16, 0.16, 2.2, -0.35, 2.25, 0.08, mat.yellow);
    const bridge = k.part(0.4, 2.3, -0.5);
    bridge.box(1.55, 0.14, 0.2, -0.02, 0.1, 0, mat.deep);
    const head = bridge.part(0, 0, 0);
    head.cyl(0.05, 1.5, 0, 0, 0, mat.steel);
    head.box(0.96, 0.08, 0.96, 0, -0.08, 0, mat.dark);
    const layer = head.part(0, -0.4, 0);
    cartons(layer, 0);
    const top = k.part(0.4, 0.78, 0.35);
    cartons(top, 0);
    k.belt(0.9, 0.75, -0.55, 0.9, -0.72);
    k.anim((p) => {
      const over = keys(p, [[0, 0], [0.25, 0], [0.45, 1], [0.7, 1], [0.95, 0], [1, 0]]);
      const down = p < 0.5 ? 0 : keys(p, [[0.45, 0], [0.57, 1], [0.62, 1], [0.72, 0]]);
      bridge.root.position.z = -0.5 + over * 0.85;
      head.root.position.y = -0.55 * over * down - 0.32 * down;
      layer.root.visible = p > 0.05 && p < 0.6;
      layer.root.scale.setScalar(p < 0.15 ? Math.max(0.01, (p - 0.05) * 10) : 1);
      top.root.visible = p >= 0.6;
      top.root.scale.setScalar(p > 0.93 ? Math.max(0.01, (1 - p) * 14) : 1);
    });
  },

  dough(k) {
    k.vents(6, 0.3, -0.65, 0.4, 0.477);
    k.door(0.42, 0.6, -0.65, 0.78, 0.477);
    k.box(1.7, 0.2, 1.2, -0.05, 0, 0, mat.deep);
    k.box(0.6, 1.75, 0.95, -0.65, 0.2, 0, mat.shell, 0.12);
    k.box(1.5, 0.45, 0.8, -0.1, 1.85, 0, mat.shell, 0.16);
    k.box(0.5, 0.05, 0.82, -0.65, 1.5, 0, mat.teal, 0.01);
    // The bowl turns with the dough while the spiral kneads.
    const bowl = k.part(0.38, 0.28, 0);
    bowl.cyl(0.5, 0.62, 0, 0, 0, mat.steel, { top: 0.66, sides: 48 });
    bowl.ring(0.66, 0.035, 0, 0.62, 0, mat.steel);
    const dough = bowl.ball(0.56, 0, 0.56, 0, mat.paper);
    dough.scale.y = 0.36;
    for (let i = 0; i < 3; i++) bowl.ball(0.2, Math.cos(i * 2.1) * 0.3, 0.68, Math.sin(i * 2.1) * 0.3, mat.paper).scale.y = 0.6;
    k.spin(bowl.root, 1);
    const hook = k.part(0.48, 0.95, 0);
    hook.cyl(0.05, 0.95, 0, 0.1, 0, mat.steel);
    hook.pipe(
      Array.from({ length: 22 }, (_, i): [number, number, number] => [
        Math.cos(i * 0.55) * 0.18 * (1 - i / 40),
        i * 0.034,
        Math.sin(i * 0.55) * 0.18 * (1 - i / 40),
      ]),
      0.05,
      mat.steel,
      0.04,
    );
    k.spin(hook.root, 4);
    k.box(0.02, 0.3, 0.4, -0.34, 1.4, 0, mat.dark, 0.01);
    k.box(0.02, 0.14, 0.24, 0.66, 2, 0, mat.screen, 0.01);
  },

  pasteurizer(k) {
    k.motor(0.42, 0.13, -0.45, 0.29, 0.86, mat.body);
    for (const x of [-0.7, -0.02]) k.bolts(12, 0.35, x, 1.82, -0.5, "y", true);
    k.box(2.2, 0.12, 1.9, 0, 0, 0, mat.deep);
    for (const [x, m] of [[-0.7, mat.teal], [-0.02, mat.hot]] as const) {
      k.cyl(0.33, 1.5, x, 0.3, -0.5, mat.steel, { sides: 40 });
      k.cyl(0.33, 0.14, x, 1.8, -0.5, mat.steel, { top: 0.08, sides: 40 });
      k.ring(0.335, 0.035, x, 1.3, -0.5, m);
      for (const s of [-1, 1]) k.box(0.06, 0.3, 0.06, x + s * 0.2, 0.1, -0.35, mat.dark);
    }
    // Plate heat exchanger.
    k.box(0.09, 0.95, 0.6, -0.8, 0.15, 0.5, mat.body);
    for (let i = 0; i < 9; i++) k.box(0.045, 0.8, 0.5, -0.68 + i * 0.07, 0.22, 0.5, i % 2 ? mat.steel : mat.shell, 0.008);
    k.box(0.09, 0.95, 0.6, -0.02, 0.15, 0.5, mat.body);
    // Holding coil: cold milk in, hot milk through, dots show the flow.
    for (let i = 0; i < 5; i++) k.ring(0.34, 0.045, 0.72, 0.55 + i * 0.2, 0.35, mat.steel);
    k.cyl(0.05, 1.2, 0.72, 0.12, 0.35, mat.dark);
    for (let i = 0; i < 6; i++) {
      const drop = k.ball(0.07, 0, 0, 0, mat.hot);
      k.anim((p) => {
        const at = (p + i / 6) % 1,
          a = at * Math.PI * 10;
        drop.position.set(0.72 + Math.cos(a) * 0.34, 0.55 + at * 0.8, 0.35 + Math.sin(a) * 0.34);
        drop.scale.setScalar(Math.max(0.001, Math.min(1, at * 10, (1 - at) * 10)));
      });
    }
    k.pipe([[-0.02, 0.9, 0.5], [0.3, 0.9, 0.5], [0.72, 0.5, 0.35]], 0.04, mat.steel);
    k.pipe([[0.72, 1.4, 0.35], [0.72, 2.2, 0.1], [-0.02, 2.2, -0.5], [-0.02, 1.9, -0.5]], 0.04, mat.copper);
    k.steam(-0.02, 1.95, -0.5, 0.1);
    k.panel(0.85, -0.7, 1.35);
  },

  washer(k) {
    k.motor(0.4, 0.13, 0.75, 0.3, 0.58, mat.body);
    k.tower(0.5, 1.66, -0.4);
    k.belt(2.36, 0.5, 0, 0.8);
    k.box(1.3, 0.3, 1.2, -0.05, 0.1, 0, mat.body);
    k.box(1.3, 0.24, 1.2, -0.05, 1.42, 0, mat.shell, 0.06);
    k.box(1.3, 0.75, 0.06, -0.05, 0.68, -0.55, mat.shell);
    k.box(1.26, 1.05, 0.03, -0.05, 0.4, 0.57, mat.glass, 0.01);
    for (const x of [-0.68, 0.58]) for (const z of [-0.55, 0.55]) k.box(0.08, 1.4, 0.08, x, 0.05, z, mat.body);
    k.flow(6, [-1.1, 0.5, 0], [1.1, 0.5, 0], (item) => {
      for (const z of [-0.24, 0, 0.24]) bottle(item, 0, z, { cap: false, full: false });
    }, 2);
    k.pipe([[-0.6, 1.36, 0.1], [0.5, 1.36, 0.1]], 0.04, mat.copper);
    for (let i = 0; i < 18; i++) {
      const drop = k.box(0.02, 0.11, 0.02, 0, 0, 0, mat.liquid, 0.008);
      const x = -0.55 + (i % 6) * 0.21,
        z = -0.25 + Math.floor(i / 6) * 0.25;
      k.anim((p) => drop.position.set(x, 1.32 - ((p * 8 + i * 0.37) % 1) * 0.75, z));
    }
    k.cyl(0.13, 0.3, -0.4, 1.66, -0.25, mat.steel);
    k.steam(-0.4, 1.95, -0.25, 0.13);
    k.box(0.3, 0.22, 0.03, 0.3, 1.44, 0.6, mat.screen, 0.01);
  },

  capper(k) {
    k.vents(6, 0.6, 0, 0.2, -0.247);
    k.tower(0.4, 1.5, -0.8);
    k.belt(2.3, 0.6, 0.35, 0.36);
    k.flow(3, [-1.1, 0.6, 0.35], [0, 0.6, 0.35], (item) => bottle(item, 0, 0, { cap: false }), 3);
    k.flow(3, [0, 0.6, 0.35], [1.1, 0.6, 0.35], (item) => bottle(item), 3);
    k.box(1, 1.5, 0.7, 0, 0, -0.6, mat.shell);
    k.box(0.5, 0.45, 0.95, 0, 1.5, -0.2, mat.body, 0.08);
    const chuck = k.part(0, 1.2, 0.18);
    chuck.cyl(0.06, 0.4, 0, 0, 0, mat.steel);
    chuck.cyl(0.13, 0.14, 0, -0.03, 0, mat.yellow, { sides: 6 });
    k.spin(chuck.root, 6);
    k.anim((p) => (chuck.root.position.y = 1.42 - 0.2 * swing(p + 1 / 6, 3)));
    chuck.root.position.z = 0.35;
    k.box(0.3, 0.2, 0.4, 0, 1.62, 0.3, mat.body, 0.06);
    // Cap hopper and its chute.
    k.cyl(0.2, 0.5, -0.25, 1.98, -0.55, mat.steel, { top: 0.48, sides: 40 });
    const caps = k.part(-0.25, 2.42, -0.55);
    for (let i = 0; i < 12; i++) caps.cyl(0.07, 0.07, Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), (i % 3) * 0.04, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i), mat.teal, { sides: 16 }).rotation.x = i;
    k.spin(caps.root, 1);
    k.pipe([[0.1, 2.1, -0.45], [0.45, 1.95, -0.1], [0.12, 1.4, 0.32]], 0.05, mat.glass);
    k.panel(0.85, -0.65, 1.35);
  },
} satisfies Models;
