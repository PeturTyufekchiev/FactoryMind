import { Kit, keys, mat, swing, type Mat, type Models } from "../kit";

const board = (k: Kit, chips = true) => {
  k.box(0.5, 0.03, 0.42, 0, 0, 0, mat.board, 0.008);
  if (!chips) return;
  k.box(0.12, 0.04, 0.12, -0.1, 0.03, 0.05, mat.dark, 0.008);
  for (const z of [-0.12, 0, 0.12]) k.box(0.06, 0.05, 0.04, 0.14, 0.03, z, mat.copper, 0.008);
};
/** An LED bulb standing on y = 0. */
const bulb = (k: Kit, x = 0, z = 0, lit = false) => {
  k.cyl(0.05, 0.08, x, 0, z, mat.steel, { sides: 16 });
  k.cyl(0.055, 0.1, x, 0.08, z, mat.shell, { top: 0.1, sides: 20 });
  return k.ball(0.115, x, 0.25, z, lit ? mat.glow : mat.paper);
};
/** The cabinet shared by the electronics machines; the roof and stripe tell them apart. */
function cell(k: Kit, roof: "none" | "glass" | "back" | "full", stripe: Mat) {
  k.box(2, 0.75, 1.5, 0, 0, -0.1, mat.shell);
  k.box(2.02, 0.1, 1.52, 0, 0.6, -0.1, stripe);
  k.vents(6, 0.5, -0.55, 0.16, 0.652);
  k.door(0.7, 0.46, 0.4, 0.08, 0.652);
  if (roof === "none") return;
  for (const x of [-0.94, 0.94]) for (const z of [-0.78, 0.58]) k.box(0.09, 0.95, 0.09, x, 0.75, z, mat.body);
  if (roof === "full") k.box(2, 0.2, 1.5, 0, 1.68, -0.1, mat.shell, 0.06);
  if (roof === "back") k.box(2, 0.3, 0.6, 0, 1.68, -0.55, stripe, 0.06);
  if (roof === "glass") {
    k.box(1.96, 0.02, 1.46, 0, 1.72, -0.1, mat.glass, 0.005);
    for (const z of [-0.78, 0.58]) k.box(1.96, 0.09, 0.09, 0, 1.66, z, mat.body);
    for (const x of [-0.94, 0.94]) k.box(0.09, 0.09, 1.4, x, 1.66, -0.1, mat.body);
  }
  k.box(1.8, 0.93, 0.02, 0, 0.75, 0.62, mat.glass, 0.005);
  k.tower(0.8, 1.76, -0.6);
}

/** Circuit boards, LED lamps and their tests. */
export const electronics = {
  pcb(k) {
    cell(k, "none", mat.teal);
    for (const x of [-0.75, 0.75]) k.box(0.12, 0.8, 0.14, x, 0.75, -0.55, mat.body);
    k.belt(2.3, 0.86, 0, 0.42);
    k.flow(3, [-1.1, 0.87, 0], [1.1, 0.87, 0], (item) => board(item, false), 2);
    // The squeegee spreads paste over the stencil.
    k.box(0.8, 0.03, 0.7, 0, 1.12, 0, mat.steel, 0.01);
    k.box(0.5, 0.035, 0.42, 0, 1.122, 0, mat.copper, 0.01);
    k.box(1.7, 0.08, 0.1, 0, 1.45, -0.35, mat.dark);
    const wiper = k.part(0, 1.16, 0);
    wiper.box(0.06, 0.2, 0.6, 0, 0, 0, mat.yellow, 0.02).rotation.z = 0.25;
    wiper.box(0.12, 0.1, 0.8, 0, 0.2, -0.05, mat.deep);
    k.anim((p) => (wiper.root.position.x = -0.32 + 0.64 * swing(p, 2)));
  },

  led(k) {
    cell(k, "glass", mat.yellow);
    k.belt(2.3, 0.86, 0.1, 0.5);
    const panel = k.part(0, 0.87, 0.1);
    panel.box(0.9, 0.03, 0.46, 0, 0, 0, mat.board, 0.008);
    const spots = Array.from({ length: 8 }, (_, i) => [-0.33 + (i % 4) * 0.22, i < 4 ? -0.11 : 0.11]);
    const chips = spots.map(([x, z]) => panel.box(0.09, 0.05, 0.09, x, 0.03, z, mat.glow, 0.01));
    // Reels feed the parts from the back.
    for (let i = 0; i < 4; i++) {
      const reel = k.part(-0.6 + i * 0.4, 1.1, -0.62);
      reel.cyl(0.2, 0.06, 0, 0, 0, mat.deep, { axis: "x" });
      reel.cyl(0.07, 0.08, 0, 0, 0, mat.yellow, { axis: "x" });
      reel.box(0.07, 0.3, 0.03, 0, -0.15, 0, mat.steel, 0.005);
      k.spin(reel.root, 1, "x");
    }
    k.box(1.8, 0.08, 0.1, 0, 1.52, -0.3, mat.dark);
    const arm = k.part(0, 1.5, 0);
    arm.box(0.14, 0.1, 1, 0, 0, -0.1, mat.deep);
    const head = arm.part(0, 0, 0);
    head.box(0.2, 0.22, 0.2, 0, -0.12, 0, mat.yellow);
    const needle = head.cyl(0.025, 0.3, 0, -0.35, 0, mat.steel);
    k.anim((p) => {
      const step = Math.min(7, Math.floor(p * 9)),
        at = (p * 9) % 1,
        next = spots[Math.min(7, step)];
      const last = step ? spots[step - 1] : [0, -0.11];
      const go = p > 8 / 9 ? 1 - at : keys(at, [[0, 0], [0.5, 1]]);
      arm.root.position.x = p > 8 / 9 ? spots[7][0] * go : last[0] + (next[0] - last[0]) * go;
      head.root.position.z = 0.1 + (p > 8 / 9 ? -0.11 + 0.22 * go : last[1] + (next[1] - last[1]) * go);
      needle.position.y = -0.2 - (p > 8 / 9 ? 0 : 0.14 * keys(at, [[0.5, 0], [0.7, 1], [0.95, 0]]));
      chips.forEach((chip, i) => (chip.visible = p * 9 > i + 0.7));
    });
  },

  driver(k) {
    cell(k, "back", mat.red);
    k.belt(2.3, 0.86, 0.1, 0.5);
    k.flow(3, [-1.1, 0.87, 0.1], [1.1, 0.87, 0.1], (item) => {
      board(item);
      for (const z of [-0.12, 0.08]) item.cyl(0.05, 0.14, 0.02, 0.03, z, mat.body, { sides: 16 });
    }, 1);
    // Soldering head: touches down with a spark.
    k.box(1.7, 0.1, 0.12, 0, 1.5, -0.3, mat.dark);
    const iron = k.part(0, 1.35, 0.1);
    iron.box(0.18, 0.2, 0.5, 0, 0.1, -0.2, mat.yellow);
    iron.cyl(0.012, 0.32, 0, -0.2, 0, mat.copper, { top: 0.05 });
    const touch = (p: number) => swing(p, 3) > 0.75;
    k.anim((p) => (iron.root.position.y = 1.36 - 0.14 * swing(p, 3)));
    k.sparks(0, 1.02, 0.1, touch);
    k.pipe([[0.1, 1.5, -0.1], [0.5, 1.6, -0.2], [0.6, 1.3, -0.6]], 0.03, mat.red);
    k.cyl(0.17, 0.08, 0.6, 1.2, -0.6, mat.steel, { axis: "z" });
  },

  housing(k) {
    k.vents(5, 0.5, -0.5, 0.12, 0.952);
    k.door(0.6, 0.38, 0.5, 0.06, 0.952);
    k.box(2, 0.65, 1.9, 0, 0, 0, mat.shell);
    k.box(2.02, 0.1, 1.92, 0, 0.5, 0, mat.body);
    // Rotary table: a housing and a dome meet under the press.
    const table = k.part(0.1, 0.65, 0.15);
    table.cyl(0.78, 0.07, 0, 0, 0, mat.steel, { sides: 48 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2,
        x = Math.cos(a) * 0.56,
        z = Math.sin(a) * 0.56;
      table.cyl(0.13, 0.05, x, 0.07, z, mat.dark, { sides: 24 });
      const seat = table.part(x, 0.12, z);
      bulb(seat);
    }
    k.anim((p) => {
      const step = Math.floor(p * 6),
        at = p * 6 - step;
      table.root.rotation.y = -((step + keys(at, [[0, 0], [0.45, 1]])) / 6) * Math.PI * 2 + Math.PI / 6;
    });
    k.box(0.4, 1.75, 0.36, -0.6, 0.65, -0.72, mat.body);
    k.box(0.36, 0.3, 0.85, -0.39, 2.1, -0.4, mat.body, 0.06);
    const ram = k.part(-0.385, 1.7, -0.13);
    ram.cyl(0.07, 0.7, 0, 0, 0, mat.steel);
    ram.cyl(0.14, 0.12, 0, -0.06, 0, mat.yellow);
    k.anim((p) => (ram.root.position.y = 1.72 - 0.42 * keys((p * 6) % 1, [[0.45, 0], [0.65, 1], [0.75, 1], [1, 0]])));
    k.panel(0.8, -0.75, 1.75);
  },

  tester(k) {
    cell(k, "full", mat.body);
    k.box(1.7, 0.06, 0.9, 0, 0.75, 0, mat.dark);
    // Lamps light up one after another.
    for (let i = 0; i < 8; i++) {
      const x = -0.6 + (i % 4) * 0.4,
        z = i < 4 ? -0.2 : 0.25;
      const seat = k.part(x, 0.81, z);
      const off = bulb(seat),
        on = bulb(seat, 0, 0, true);
      const halo = seat.ball(0.18, 0, 0.25, 0, mat.halo);
      k.anim((p) => {
        const lit = (p * 8 - i + 8) % 8 < 5;
        on.visible = halo.visible = lit;
        off.visible = !lit;
      });
    }
    k.box(1.5, 0.45, 0.05, 0, 1.15, -0.72, mat.dark);
    for (let i = 0; i < 7; i++) {
      const bar = k.box(0.12, 0.3, 0.03, -0.55 + i * 0.18, 1.2, -0.68, mat.screen, 0.005);
      k.anim((p) => {
        bar.scale.y = 0.3 + 0.7 * swing(p + i * 0.13, 2);
        bar.position.y = 1.2 + 0.15 * bar.scale.y;
      });
    }
  },
} satisfies Models;
