import { keys, mat, swing, type Models } from "../kit";

/** Metal, plastics, wood, textile and paper. */
export const workshop = {
  cnc(k) {
    k.tower(0.8, 2.15, 0.4);
    k.box(0.03, 0.42, 0.05, 0.36, 1, 0.64, mat.steel, 0.012);
    k.vents(6, 0.5, -0.55, 0.14, 0.652);
    for (let i = 0; i < 7; i++) k.chip(0.012, 0.02, 0.6, 1.052, 0.95 + i * 0.07, -0.1, mat.dark);
    k.box(2.1, 0.55, 1.5, 0, 0, -0.1, mat.deep);
    k.box(2.1, 1.5, 0.12, 0, 0.55, -0.79, mat.shell);
    k.box(0.12, 1.5, 1.5, -0.99, 0.55, -0.1, mat.shell);
    k.box(0.62, 1.5, 1.5, 0.74, 0.55, -0.1, mat.shell, 0.06);
    k.box(2.1, 0.2, 1.5, 0, 1.95, -0.1, mat.shell, 0.06);
    k.box(1.4, 0.12, 0.04, -0.25, 1.9, 0.64, mat.teal, 0.01);
    k.box(1.36, 1.38, 0.02, -0.25, 0.55, 0.62, mat.glass, 0.005);
    k.box(0.34, 0.42, 0.04, 0.74, 1.35, 0.66, mat.dark);
    k.box(0.27, 0.24, 0.03, 0.74, 1.48, 0.685, mat.screen, 0.01);
    for (const x of [0.66, 0.74, 0.82]) k.box(0.05, 0.05, 0.03, x, 1.39, 0.685, x > 0.8 ? mat.red : mat.teal, 0.01);
    // The table feeds the part under the spindle.
    const table = k.part(-0.25, 0.55, 0);
    table.box(0.9, 0.1, 0.6, 0, 0, 0, mat.steel);
    table.box(0.5, 0.22, 0.34, 0, 0.1, 0, mat.body);
    table.box(0.38, 0.05, 0.07, 0, 0.3, 0, mat.copper, 0.01);
    k.anim((p) => (table.root.position.x = -0.4 + 0.3 * swing(p)));
    k.box(0.36, 0.7, 0.36, -0.25, 1.28, -0.12, mat.body);
    const tool = k.part(-0.25, 0.92, 0);
    tool.cyl(0.1, 0.24, 0, 0.16, 0, mat.dark);
    tool.cyl(0.04, 0.24, 0, -0.04, 0, mat.steel, { sides: 5 });
    k.spin(tool.root, 9);
    k.sparks(-0.25, 0.9, 0.02);
  },

  press(k) {
    k.pipe([[0, 2.85, 0], [0.62, 2.85, 0], [0.62, 2.62, -0.3]], 0.045, mat.copper);
    k.motor(0.5, 0.15, -0.4, 2.8, -0.35, mat.body);
    k.vents(5, 0.6, 0.3, 0.12, 0.652);
    k.box(1.7, 0.5, 1.3, 0, 0, 0, mat.deep);
    for (const x of [-0.68, 0.68]) for (const z of [-0.48, 0.48]) k.cyl(0.09, 1.7, x, 0.5, z, mat.steel);
    k.box(1.7, 0.45, 1.3, 0, 2.15, 0, mat.body, 0.07);
    k.cyl(0.3, 0.35, 0, 2.6, 0, mat.yellow);
    k.box(0.9, 0.14, 0.8, 0, 0.5, 0, mat.steel);
    const ram = k.part(0, 1.2, 0);
    ram.box(1.6, 0.24, 1.2, 0, 0.22, 0, mat.yellow, 0.05);
    ram.box(0.7, 0.24, 0.6, 0, 0, 0, mat.steel);
    ram.chip(1.606, 0.06, 1.206, 0, 0.27, 0, mat.hazard);
    ram.cyl(0.16, 0.9, 0, 0.44, 0, mat.steel);
    const blank = k.box(0.6, 0.2, 0.5, 0, 0.64, 0, mat.hot, 0.03);
    k.anim((p) => {
      const at = (p * 2) % 1,
        down = keys(at, [[0, 0], [0.35, 1], [0.5, 1], [0.8, 0], [1, 0]]);
      ram.root.position.y = 1.36 - 0.6 * down;
      const flat = at < 0.3 ? 1 : keys(at, [[0.3, 1], [0.35, 0.5], [0.9, 0.5], [1, 1]]);
      blank.scale.set(1.15 - 0.15 * flat, flat, 1.15 - 0.15 * flat);
      blank.position.y = 0.64 + 0.1 * flat;
    });
    k.panel(-1, 1, 1.2);
  },

  injection(k) {
    k.tower(-1, 1.15, -0.2);
    k.vents(4, 0.5, 0.6, 0.12, 0.477);
    k.vents(4, 0.5, -0.2, 0.12, 0.477);
    k.pipe([[-0.8, 1.17, -0.1], [-0.3, 1.32, -0.2], [0.02, 1.4, -0.3]], 0.024, mat.dark);
    k.box(2.3, 0.6, 0.95, 0, 0, 0, mat.shell);
    k.box(2.32, 0.1, 0.97, 0, 0.42, 0, mat.teal);
    // Barrel, heater bands and hopper.
    k.cyl(0.15, 0.95, -0.55, 0.98, 0, mat.steel, { axis: "x" });
    for (const x of [-0.8, -0.6, -0.4]) k.cyl(0.18, 0.1, x, 0.98, 0, mat.copper, { axis: "x" });
    k.box(0.36, 0.55, 0.6, -0.95, 0.6, 0, mat.body);
    k.cyl(0.1, 0.42, -0.72, 1.13, 0, mat.steel, { top: 0.36, sides: 4 }).rotation.y = Math.PI / 4;
    for (let i = 0; i < 5; i++) k.ball(0.09, -0.72 + Math.cos(i * 1.3) * 0.12, 1.53, Math.sin(i * 1.3) * 0.12, mat.red);
    // The mould opens and the part drops out.
    k.box(0.16, 0.8, 0.8, 0.02, 0.6, 0, mat.body);
    k.box(0.14, 0.56, 0.56, 0.17, 0.72, 0, mat.steel);
    k.box(0.16, 0.8, 0.8, 1.05, 0.6, 0, mat.body);
    for (const y of [0.7, 1.28]) for (const z of [-0.32, 0.32]) k.cyl(0.035, 1, 0.55, y, z, mat.steel, { axis: "x" });
    const half = k.part(0.3, 0.6, 0);
    half.box(0.14, 0.56, 0.56, 0.01, 0.12, 0, mat.steel);
    half.box(0.14, 0.8, 0.8, 0.15, 0, 0, mat.yellow);
    half.cyl(0.09, 0.5, 0.45, 0.4, 0, mat.steel, { axis: "x" });
    const part = k.box(0.12, 0.28, 0.28, 0.3, 0.85, 0, mat.red);
    k.anim((p) => {
      const at = (p * 2) % 1,
        open = keys(at, [[0, 0], [0.45, 0], [0.65, 1], [0.85, 1], [1, 0]]);
      half.root.position.x = 0.3 + 0.32 * open;
      part.visible = at > 0.5 && at < 0.86;
      part.position.set(0.32 + 0.1 * open, 1 - keys(at, [[0.66, 0], [0.85, 1]]) ** 2 * 0.3, 0);
    });
    k.panel(-1, 0.95, 1.25);
  },

  welder(k) {
    for (const [i, m] of [mat.steel, mat.copper].entries()) {
      k.cyl(0.1, 0.85, -0.86, 0, 0.1 + i * 0.24, m, { sides: 24 });
      k.ball(0.1, -0.86, 0.85, 0.1 + i * 0.24, m);
      k.cyl(0.03, 0.12, -0.86, 0.92, 0.1 + i * 0.24, mat.dark, { sides: 10 });
    }
    // Safety fence on the two far sides.
    for (const [w, d, x, z] of [[2.2, 0.03, 0, -1.08], [0.03, 2.2, -1.08, 0]]) {
      k.box(w, 1.1, d, x, 0.1, z, mat.amber, 0.005);
      k.box(w + 0.05, 0.06, d + 0.03, x, 1.18, z, mat.yellow, 0.01);
    }
    for (const [x, z] of [[-1.08, -1.08], [1.08, -1.08], [-1.08, 1.08]]) k.box(0.09, 1.3, 0.09, x, 0, z, mat.yellow);
    k.box(1, 0.6, 0.8, 0.45, 0, 0.4, mat.deep);
    k.box(1.06, 0.06, 0.86, 0.45, 0.6, 0.4, mat.steel);
    k.box(0.8, 0.05, 0.5, 0.45, 0.66, 0.4, mat.body);
    k.box(0.8, 0.26, 0.05, 0.45, 0.7, 0.32, mat.body);
    k.cyl(0.32, 0.35, -0.5, 0, -0.45, mat.dark);
    const turn = k.part(-0.5, 0.35, -0.45);
    turn.cyl(0.26, 0.3, 0, 0, 0, mat.red);
    turn.cyl(0.17, 0.5, 0, 0.42, 0, mat.dark, { axis: "z" });
    const lower = turn.part(0, 0.42, 0);
    lower.box(0.22, 1.15, 0.26, 0, 0, 0, mat.red, 0.09);
    lower.root.rotation.z = -0.1;
    const upper = lower.part(0, 1.15, 0);
    upper.cyl(0.15, 0.42, 0, 0, 0, mat.dark, { axis: "z" });
    upper.box(1.1, 0.18, 0.2, 0.45, -0.09, 0, mat.red, 0.07);
    upper.root.rotation.z = -0.35;
    upper.pipe([[-0.1, 0.1, 0.05], [0.3, 0.26, 0.08], [0.95, 0.12, 0.04]], 0.022, mat.dark);
    for (const on of [lower, upper]) on.cyl(0.1, 0.52, 0, 0, 0, mat.steel, { axis: "z" });
    const torch = upper.part(1.0, 0, 0);
    torch.cyl(0.025, 0.42, 0, -0.46, 0, mat.copper, { top: 0.05 });
    torch.box(0.14, 0.16, 0.16, 0, -0.08, 0, mat.dark);
    torch.root.rotation.z = 0.45;
    // The torch follows the seam and back.
    const aim = (p: number) => -0.72 + 0.3 * swing(p);
    k.anim((p) => (turn.root.rotation.y = aim(p)));
    const seam = k.part(-0.5, 0, -0.45);
    seam.sparks(1.26, 0.86, 0);
    k.anim((p) => (seam.root.rotation.y = aim(p)));
  },

  paint(k) {
    k.vents(3, 0.5, 0.45, 1.86, 0.802);
    k.chip(1.7, 0.05, 0.02, 0, 0.17, 0.79, mat.hazard);
    k.box(1.9, 0.14, 1.6, 0, 0, 0, mat.deep);
    k.box(1.9, 1.7, 0.1, 0, 0.14, -0.75, mat.shell);
    k.box(1.9, 0.22, 1.6, 0, 1.8, 0, mat.shell, 0.06);
    for (const x of [-0.9, 0.9]) k.box(0.1, 1.7, 0.1, x, 0.14, 0.72, mat.body);
    k.box(1.7, 1.66, 0.02, 0, 0.14, 0.76, mat.glass, 0.005);
    for (let i = 0; i < 6; i++) k.box(0.24, 1.2, 0.03, -0.75 + i * 0.3, 0.35, -0.69, mat.body, 0.01);
    // Parts hang from a rail and change colour under the gun.
    k.box(2.36, 0.07, 0.07, 0, 1.7, 0, mat.dark);
    const door = (m: typeof mat.red) => (item: import("../kit").Kit) => {
      item.cyl(0.015, 0.3, 0, 0.75, 0, mat.steel);
      item.box(0.36, 0.72, 0.08, 0, 0, 0, m, 0.04);
    };
    k.flow(2, [-1.05, 0.65, 0], [0, 0.65, 0], door(mat.steel), 1);
    k.flow(2, [0, 0.65, 0], [1.05, 0.65, 0], door(mat.teal), 1);
    const gun = k.part(0, 1, 0.52);
    gun.box(0.12, 0.14, 0.24, 0, 0, 0.02, mat.yellow);
    gun.cyl(0.03, 0.14, 0, 0.07, -0.14, mat.steel, { axis: "z" });
    k.box(0.07, 1.6, 0.07, 0, 0.14, 0.62, mat.dark);
    k.anim((p) => (gun.root.position.y = 0.6 + 0.65 * swing(p, 3)));
    for (let i = 0; i < 8; i++) {
      const drop = gun.puff(0, 0.07, 0, 0.2, "#4fb5aa", 0.4);
      k.anim((p) => {
        const at = (p * 8 + i / 8) % 1;
        drop.position.set(Math.sin(i * 2.2) * 0.16 * at, 0.07 + Math.cos(i * 2.2) * 0.16 * at, -0.2 - at * 0.28);
        drop.scale.setScalar(0.12 + at * 0.4);
        drop.material.opacity = 0.55 * (1 - at);
      });
    }
    for (const x of [-0.45, 0.45]) {
      k.cyl(0.28, 0.14, x, 2, -0.1, mat.deep);
      const fan = k.part(x, 2.15, -0.1);
      for (const i of [0, 1, 2]) fan.box(0.48, 0.02, 0.1, 0, 0, 0, mat.steel, 0.008).rotation.y = (i * Math.PI) / 3;
      k.spin(fan.root, 3);
    }
  },

  saw(k) {
    k.motor(0.42, 0.14, 0.55, 0.3, 0.76, mat.deep);
    k.pipe([[-0.7, 0.5, -0.6], [-0.7, 0.5, -0.95], [-0.7, 1.7, -0.95]], 0.09, mat.steel);
    k.box(1.7, 0.7, 1.3, 0, 0, 0, mat.body);
    k.box(2.2, 0.08, 1.6, 0, 0.7, 0, mat.steel);
    k.box(0.4, 0.3, 0.04, -0.45, 0.25, 0.65, mat.dark);
    k.box(2.2, 0.1, 0.05, 0, 0.78, -0.55, mat.yellow);
    const blade = k.part(0.1, 0.85, 0.12);
    blade.cyl(0.44, 0.025, 0, 0, 0, mat.steel, { axis: "z", sides: 48 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      blade.box(0.06, 0.07, 0.03, Math.cos(a) * 0.45, Math.sin(a) * 0.45 - 0.035, 0, mat.dark, 0.005).rotation.z = a;
    }
    blade.cyl(0.08, 0.06, 0, 0, 0, mat.red, { axis: "z" });
    k.spin(blade.root, -4, "z");
    k.box(0.5, 0.06, 0.12, -0.1, 1.42, 0.12, mat.yellow);
    k.box(0.08, 0.66, 0.1, -0.45, 0.78, 0.12, mat.yellow);
    // A board goes past the blade and leaves in two halves.
    const plank = k.part(0, 0.78, 0.12);
    for (const z of [-0.2, 0.2]) plank.box(1, 0.1, 0.36, 0, 0, z, mat.wood, 0.01);
    k.anim((p) => {
      plank.root.position.x = -0.62 + 1.24 * keys(p, [[0, 0], [0.85, 1], [1, 1]]);
      plank.root.scale.setScalar(Math.max(0.001, Math.min(1, p * 12, (1 - p) * 12)));
    });
    for (let i = 0; i < 8; i++) {
      const dust = k.ball(0.03, 0, 0, 0, mat.wood);
      k.anim((p) => {
        const at = (p * 8 + i / 8) % 1;
        dust.position.set(-0.2 - at * 0.5, 0.95 + at * 0.35 - at * at * 0.4, 0.12 + Math.sin(i * 2) * at * 0.2);
      });
    }
  },

  laser(k) {
    k.tower(-0.95, 0.63, -0.68);
    k.door(0.55, 0.4, 0.55, 0.07, 0.802);
    k.vents(5, 0.5, -0.2, 0.12, 0.802);
    k.box(2.2, 0.55, 1.6, 0, 0, 0, mat.deep);
    k.box(2.2, 0.08, 1.6, 0, 0.55, 0, mat.body);
    for (let i = 0; i < 13; i++) k.box(0.03, 0.08, 1.35, -0.9 + i * 0.15, 0.6, 0, mat.dark, 0.005);
    k.box(1.7, 0.04, 1.15, 0, 0.68, 0, mat.steel, 0.008);
    // Cut outlines already on the sheet.
    for (const x of [-0.5, 0.5]) k.ring(0.24, 0.014, x, 0.725, -0.2, mat.dark);
    for (const z of [-0.74, 0.74]) k.box(2.2, 0.12, 0.1, 0, 0.63, z, mat.yellow);
    const bridge = k.part(0, 0.75, 0);
    for (const z of [-0.74, 0.74]) bridge.box(0.24, 0.45, 0.12, 0, 0, z, mat.shell);
    bridge.box(0.26, 0.2, 1.6, 0, 0.4, 0, mat.shell, 0.05);
    const head = bridge.part(0, 0, 0);
    head.box(0.24, 0.34, 0.22, 0.2, 0.32, 0, mat.teal);
    head.cyl(0.03, 0.18, 0.2, 0.16, 0, mat.copper, { top: 0.09 });
    head.cyl(0.012, 0.2, 0.2, -0.03, 0, mat.beam);
    head.sparks(0.2, -0.01, 0);
    k.anim((p) => {
      const a = p * Math.PI * 2;
      bridge.root.position.x = -0.2 + Math.cos(a) * 0.3;
      head.root.position.z = 0.1 + Math.sin(a) * 0.3;
    });
    k.panel(-1, 1, 1.2);
  },

  pressbrake(k) {
    k.pipe([[-0.55, 2.45, 0], [-0.55, 2.58, 0], [0.55, 2.58, 0], [0.55, 2.45, 0]], 0.035, mat.copper);
    k.vents(5, 0.5, 0, 0.2, 0.152);
    k.tower(0.95, 1.9, -0.3);
    for (const x of [-0.95, 0.95]) k.box(0.2, 1.9, 0.9, x, 0, -0.3, mat.body, 0.06);
    k.box(1.7, 0.75, 0.3, 0, 0, 0, mat.deep);
    k.box(1.8, 0.1, 0.16, 0, 0.75, 0, mat.steel);
    const beam = k.part(0, 1.15, 0);
    beam.box(1.7, 0.7, 0.26, 0, 0.16, 0, mat.yellow, 0.05);
    beam.box(1.6, 0.18, 0.05, 0, 0, 0, mat.steel, 0.02);
    beam.chip(1.706, 0.06, 0.266, 0, 0.22, 0, mat.hazard);
    for (const x of [-0.55, 0.55]) {
      k.cyl(0.13, 0.45, x, 2.02, 0, mat.deep);
      beam.cyl(0.06, 0.5, x, 0.8, 0, mat.steel);
    }
    // The sheet folds along the punch.
    const front = k.part(0, 0.87, 0),
      back = k.part(0, 0.87, 0);
    front.box(1.3, 0.03, 0.6, 0, -0.015, 0.3, mat.shell, 0.008);
    back.box(1.3, 0.03, 0.45, 0, -0.015, -0.22, mat.shell, 0.008);
    k.anim((p) => {
      const at = (p * 2) % 1,
        down = keys(at, [[0, 0], [0.3, 0.55], [0.5, 1], [0.6, 1], [0.8, 0], [1, 0]]);
      const bend = 0.62 * keys(at, [[0.3, 0], [0.5, 1], [0.88, 1], [1, 0]]);
      beam.root.position.y = 1.16 - 0.28 * down;
      front.root.rotation.x = -bend;
      back.root.rotation.x = bend;
    });
    k.panel(-1, 0.95, 1.2);
  },

  lathe(k) {
    k.tower(-0.95, 1.45, -0.2);
    k.vents(5, 0.4, -0.6, 0.1, 0.427);
    k.door(0.45, 0.36, 0.75, 0.07, 0.427);
    k.box(2.2, 0.5, 0.85, 0, 0, 0, mat.deep);
    k.box(2.2, 0.14, 0.6, 0, 0.5, 0, mat.steel);
    k.box(0.62, 0.95, 0.8, -0.78, 0.5, 0, mat.shell, 0.08);
    k.box(0.36, 0.22, 0.03, -0.78, 1.1, 0.41, mat.screen, 0.01);
    const chuck = k.part(-0.42, 1.05, 0);
    chuck.cyl(0.3, 0.16, 0, 0, 0, mat.dark, { axis: "x" });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      chuck.box(0.14, 0.14, 0.14, 0.1, Math.cos(a) * 0.17 - 0.07, Math.sin(a) * 0.17, mat.steel, 0.02).rotation.x = -a;
    }
    chuck.cyl(0.12, 0.45, 0.32, 0, 0, mat.copper, { axis: "x", sides: 24 });
    chuck.cyl(0.08, 0.5, 0.75, 0, 0, mat.copper, { axis: "x", sides: 24 });
    chuck.box(0.42, 0.02, 0.03, 0.32, 0.115, 0, mat.dark, 0.005);
    k.spin(chuck.root, 6, "x");
    k.box(0.3, 0.6, 0.45, 0.9, 0.6, 0, mat.body, 0.06);
    k.cyl(0.1, 0.24, 0.68, 1.05, 0, mat.steel, { axis: "x", top: 0.02 });
    const slide = k.part(0, 0.64, 0.2);
    slide.box(0.34, 0.14, 0.7, 0, 0, 0.1, mat.yellow);
    slide.box(0.16, 0.3, 0.2, 0, 0.14, 0.12, mat.deep);
    slide.box(0.05, 0.05, 0.22, 0, 0.36, 0, mat.steel, 0.01);
    slide.sparks(0, 0.42, -0.08);
    k.anim((p) => (slide.root.position.x = -0.12 + 0.42 * swing(p)));
    k.cyl(0.13, 0.05, 0.35, 0.3, 0.46, mat.steel, { axis: "z" });
  },

  blowmolder(k) {
    k.tower(0.85, 2.2, -0.1);
    k.vents(3, 0.5, -0.5, 0.1, 0.402);
    k.pipe([[0.3, 2.42, -0.35], [0.6, 2.42, -0.35], [0.6, 2.2, -0.4]], 0.04, mat.copper);
    k.box(2.1, 0.5, 1.2, 0, 0, -0.2, mat.shell);
    k.box(2.12, 0.1, 1.22, 0, 0.34, -0.2, mat.teal);
    k.box(2, 0.3, 0.9, 0, 1.9, -0.3, mat.body, 0.06);
    for (const x of [-0.9, 0.9]) k.box(0.14, 1.4, 0.7, x, 0.5, -0.3, mat.body);
    // The mould closes round a preform; it opens on a full-size bottle.
    const halves = [-1, 1].map((s) => {
      const half = k.part(s * 0.3, 0.55, -0.15);
      half.box(0.3, 0.95, 0.55, s * 0.17, 0, 0, mat.steel);
      half.cyl(0.07, 0.4, s * 0.45, 0.48, 0, mat.dark, { axis: "x" });
      return half;
    });
    const pre = k.part(0, 0.6, -0.15);
    pre.cyl(0.15, 0.62, 0, 0, 0, mat.glass, { sides: 24 });
    pre.cyl(0.15, 0.2, 0, 0.62, 0, mat.glass, { top: 0.06, sides: 24 });
    const neck = k.cyl(0.06, 0.12, 0, 1.4, -0.15, mat.liquid);
    const rod = k.cyl(0.04, 0.6, 0, 1.5, -0.15, mat.steel);
    k.anim((p) => {
      const at = (p * 2) % 1,
        open = keys(at, [[0, 1], [0.2, 0], [0.6, 0], [0.8, 1], [1, 1]]);
      halves.forEach((half, i) => (half.root.position.x = (i ? 1 : -1) * (0.02 + 0.24 * open)));
      const size = keys(at, [[0, 0.32], [0.25, 0.32], [0.5, 1], [1, 1]]);
      pre.root.scale.set(size, 0.45 + 0.55 * size, size);
      pre.root.position.y = 0.6 + 0.82 * (1 - pre.root.scale.y);
      pre.root.visible = neck.visible = at < 0.94;
      rod.position.y = 1.85 - 0.12 * (1 - open);
    });
    k.belt(2.3, 0.4, 0.8, 0.36);
    k.flow(4, [-1.1, 0.4, 0.8], [1.1, 0.4, 0.8], (item) => {
      item.cyl(0.12, 0.5, 0, 0, 0, mat.glass, { sides: 20 });
      item.cyl(0.12, 0.15, 0, 0.5, 0, mat.glass, { top: 0.05, sides: 20 });
      item.cyl(0.05, 0.07, 0, 0.65, 0, mat.liquid, { sides: 16 });
    }, 2);
    k.cyl(0.17, 1.2, -0.3, 2.42, -0.35, mat.steel, { axis: "x" });
  },

  printer3d(k) {
    k.vents(4, 0.4, -0.4, 0.08, 0.852);
    k.pipe([[0, 2.3, -0.78], [0.1, 2.05, -0.5], [0, 1.6, -0.2]], 0.012, mat.dark);
    k.box(1.7, 0.3, 1.7, 0, 0, 0, mat.deep);
    for (const x of [-0.78, 0.78]) for (const z of [-0.78, 0.78]) k.box(0.1, 1.9, 0.1, x, 0.3, z, mat.dark);
    for (const z of [-0.78, 0.78]) k.box(1.66, 0.1, 0.1, 0, 2.15, z, mat.dark);
    for (const x of [-0.78, 0.78]) k.box(0.1, 0.1, 1.66, x, 2.15, 0, mat.dark);
    k.box(1.2, 0.06, 1.2, 0, 0.42, 0, mat.steel);
    // A vase grows layer by layer.
    const layers = Array.from({ length: 14 }, (_, i) =>
      k.cyl(0.25 + 0.13 * Math.sin(i * 0.42), 0.066, 0, 0.48 + i * 0.066, 0, mat.teal, { sides: 32 }),
    );
    const rail = k.part(0, 0.7, 0);
    rail.box(1.56, 0.07, 0.08, 0, 0.2, 0, mat.steel);
    const head = rail.part(0, 0, 0);
    head.box(0.26, 0.24, 0.26, 0, 0.1, 0, mat.yellow);
    head.cyl(0.02, 0.1, 0, 0, 0, mat.copper, { top: 0.06 });
    k.anim((p) => {
      const at = Math.min(1, p / 0.88),
        count = Math.floor(at * 14);
      layers.forEach((layer, i) => {
        layer.visible = i <= count;
        layer.scale.setScalar(p > 0.92 ? Math.max(0.01, (1 - p) * 12) : 1);
      });
      const r = 0.25 + 0.13 * Math.sin(count * 0.42),
        a = p * Math.PI * 28;
      rail.root.position.y = keys(p, [[0, 0.55], [0.88, 1.42], [1, 0.55]]);
      rail.root.position.z = Math.sin(a) * r * 0.9;
      head.root.position.x = Math.cos(a) * r * 0.9;
    });
    const spool = k.part(0, 2.55, -0.78);
    spool.cyl(0.3, 0.16, 0, 0, 0, mat.teal, { axis: "z" });
    for (const z of [-0.1, 0.1]) spool.cyl(0.34, 0.03, 0, 0, z, mat.dark, { axis: "z" });
    spool.box(0.1, 0.1, 0.25, 0.18, -0.05, 0, mat.shell, 0.02);
    k.spin(spool.root, 1, "z");
    k.box(0.34, 0.17, 0.03, 0.4, 0.07, 0.85, mat.screen, 0.01);
  },

  router(k) {
    for (const z of [-0.72, 0.72]) k.chip(2.1, 0.03, 0.08, 0, 0.592, z, mat.steel);
    k.vents(5, 0.6, -0.5, 0.14, 0.752);
    k.door(0.6, 0.38, 0.55, 0.06, 0.752);
    k.box(2.2, 0.5, 1.5, 0, 0, 0, mat.body);
    k.box(2.2, 0.08, 1.5, 0, 0.5, 0, mat.dark);
    k.box(1.8, 0.1, 1.1, 0, 0.58, 0, mat.wood, 0.01);
    // Carved pattern.
    for (let i = 0; i < 3; i++) k.ring(0.3 + i * 0.1, 0.012, 0, 0.685, 0, mat.carton);
    const bridge = k.part(0, 0.58, 0);
    for (const z of [-0.72, 0.72]) bridge.box(0.3, 0.85, 0.1, -0.12, 0, z, mat.shell);
    bridge.box(0.2, 0.28, 1.5, -0.12, 0.62, 0, mat.shell, 0.05);
    const head = bridge.part(0.08, 0, 0);
    head.box(0.18, 0.5, 0.26, 0, 0.35, 0, mat.red);
    head.cyl(0.09, 0.2, 0.02, 0.22, 0, mat.dark);
    const bit = head.cyl(0.03, 0.18, 0.02, 0.08, 0, mat.steel, { sides: 4 });
    k.spin(bit, 10);
    for (let i = 0; i < 8; i++) {
      const chip = head.box(0.05, 0.02, 0.03, 0, 0, 0, mat.wood, 0.004);
      k.anim((p) => {
        const at = (p * 6 + i / 8) % 1;
        chip.position.set(Math.cos(i * 2.4) * at * 0.3, 0.12 + at * 0.3 - at * at * 0.3, Math.sin(i * 2.4) * at * 0.3);
        chip.rotation.y = at * 6 + i;
      });
    }
    k.anim((p) => {
      const a = p * Math.PI * 2;
      bridge.root.position.x = Math.cos(a) * 0.5 - 0.05;
      head.root.position.z = Math.sin(a) * 0.5;
    });
  },

  loom(k) {
    k.motor(0.42, 0.13, 0.35, 0.17, 1.02, mat.deep);
    for (const z of [-0.85, 0.85]) {
      k.box(1.9, 0.2, 0.12, 0, 0.35, z, mat.body);
      for (const x of [-0.8, 0.8]) k.box(0.14, 0.9, 0.14, x, 0, z, mat.body);
      k.box(0.12, 1.9, 0.12, 0, 0, z, mat.body);
    }
    k.box(0.2, 0.18, 1.85, 0, 1.9, 0, mat.yellow);
    const yarn = k.part(-0.8, 0.9, 0);
    yarn.cyl(0.26, 1.5, 0, 0, 0, mat.paper, { axis: "z" });
    for (const z of [-0.76, 0.76]) yarn.cyl(0.36, 0.05, 0, 0, z, mat.deep, { axis: "z" });
    const cloth = k.part(0.8, 0.75, 0);
    cloth.cyl(0.24, 1.5, 0, 0, 0, mat.teal, { axis: "z" });
    for (const m of [0, 1, 2]) cloth.cyl(0.243, 0.08, 0, 0, -0.45 + m * 0.45, mat.yellow, { axis: "z" });
    k.spin(yarn.root, -1, "z");
    k.spin(cloth.root, -1, "z");
    // Two harnesses swap places; warp threads follow them.
    for (const side of [0, 1]) {
      const frame = k.part(-0.05 + side * 0.14, 1, 0);
      frame.box(0.04, 0.05, 1.5, 0, 0.55, 0, mat.wood, 0.01);
      frame.box(0.04, 0.05, 1.5, 0, 0, 0, mat.wood, 0.01);
      for (let i = 0; i < 15; i++) frame.box(0.012, 0.52, 0.012, 0, 0.03, -0.7 + i * 0.1, mat.steel, 0.003);
      const height = (p: number) => 0.88 + 0.22 * (side ? swing(p, 4) : 1 - swing(p, 4));
      k.anim((p) => (frame.root.position.y = height(p)));
      for (let i = 0; i < 8; i++) {
        const z = -0.7 + i * 0.2 + side * 0.1;
        for (const [x0, y0, x1, m] of [[-0.75, 1.15, 0.02, mat.paper], [0.5, 1.02, 0.02, mat.paper]] as const) {
          const thread = k.box(1, 0.014, 0.014, 0, 0, z, m, 0.003);
          k.anim((p) => {
            const y1 = height(p) + 0.28,
              dx = x1 - x0,
              dy = y1 - y0;
            thread.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
            thread.scale.x = Math.hypot(dx, dy);
            thread.rotation.z = Math.atan2(dy, dx);
          });
        }
      }
    }
    k.box(0.36, 0.03, 1.45, 0.66, 1.0, 0, mat.teal, 0.01);
    const shuttle = k.box(0.1, 0.07, 0.3, 0.3, 1.08, 0, mat.red, 0.03);
    k.anim((p) => (shuttle.position.z = -0.72 + 1.44 * swing(p, 2)));
  },

  sewing(k) {
    k.motor(0.42, 0.13, -0.1, 0.56, 0.1, mat.deep);
    k.box(0.4, 0.05, 0.3, -0.2, 0.05, 0.35, mat.steel, 0.012);
    k.box(2, 0.1, 1.3, 0, 0.8, 0, mat.wood);
    for (const x of [-0.85, 0.85]) {
      k.box(0.09, 0.8, 0.09, x, 0, 0, mat.deep);
      k.box(0.12, 0.08, 1.1, x, 0, 0, mat.deep);
    }
    k.box(1.6, 0.08, 0.08, 0, 0.3, 0, mat.deep);
    // Machine head.
    k.box(1.3, 0.14, 0.46, 0.1, 0.9, -0.1, mat.shell);
    k.box(0.34, 0.85, 0.36, 0.6, 1, -0.1, mat.shell, 0.09);
    k.box(1.25, 0.3, 0.32, 0.13, 1.6, -0.1, mat.shell, 0.1);
    k.box(0.28, 0.5, 0.3, -0.36, 1.36, -0.1, mat.shell, 0.08);
    k.box(0.5, 0.05, 0.02, 0.15, 1.72, 0.065, mat.teal, 0.005);
    const wheel = k.part(0.82, 1.68, -0.1);
    wheel.cyl(0.2, 0.08, 0, 0, 0, mat.dark, { axis: "x" });
    wheel.box(0.1, 0.07, 0.07, 0, 0.09, 0, mat.yellow, 0.02);
    k.spin(wheel.root, 6, "x");
    const needle = k.cyl(0.018, 0.4, -0.36, 1.1, -0.1, mat.steel);
    k.anim((p) => (needle.position.y = 1.28 - 0.11 * swing(p, 12)));
    k.box(0.12, 0.03, 0.16, -0.36, 1.07, -0.1, mat.steel, 0.01);
    // Fabric is fed under the needle; the seam moves with it.
    k.box(0.9, 0.025, 1.25, -0.45, 1.045, 0.02, mat.liquid, 0.01);
    k.flow(12, [-0.36, 1.07, 0.6], [-0.36, 1.07, -0.6], (item) => item.box(0.02, 0.012, 0.06, 0, 0, 0, mat.paper, 0.004), 6);
    const spool = k.part(0.35, 1.9, -0.1);
    spool.cyl(0.1, 0.24, 0, 0.02, 0, mat.red, { top: 0.05 });
    spool.box(0.03, 0.18, 0.02, 0.08, 0.02, 0, mat.paper, 0.005);
    k.spin(spool.root, 3);
    k.pipe([[0.35, 2.15, -0.1], [-0.1, 2.05, -0.1], [-0.36, 1.86, -0.1]], 0.008, mat.red);
  },

  printing(k) {
    k.tower(-0.5, 1.87, -0.6);
    k.motor(0.4, 0.13, 0.3, 0.17, 0.98, mat.deep);
    for (const z of [-0.72, 0.72]) k.box(1.5, 1.75, 0.12, 0.1, 0, z, z > 0 ? mat.glass : mat.body, 0.05);
    k.box(1.6, 0.16, 1.56, 0.1, 0, 0, mat.deep);
    k.box(1.5, 0.12, 1.56, 0.1, 1.75, 0, mat.body);
    const roller = (r: number, x: number, y: number, m: (typeof mat)[keyof typeof mat], turns: number) => {
      const roll = k.part(x, y, 0);
      roll.cyl(r, 1.25, 0, 0, 0, m, { axis: "z", sides: 40 });
      roll.cyl(0.05, 1.4, 0, 0, 0, mat.dark, { axis: "z" });
      roll.box(0.02, 0.05, 1.2, r - 0.005, -0.025, 0, mat.dark, 0.005);
      k.spin(roll.root, turns, "z");
    };
    // Ink units above, impression rollers below, paper between.
    ([[-0.35, mat.liquid], [0.1, mat.red], [0.55, mat.yellow]] as const).forEach(([x, m]) => {
      roller(0.17, x, 1.24, m, -2);
      roller(0.09, x, 1.52, mat.dark, 4);
      roller(0.17, x, 0.84, mat.steel, 2);
    });
    k.box(1.75, 0.02, 1.1, 0.12, 1.035, 0, mat.paper, 0.005);
    const web = k.part(-0.9, 0.72, 0);
    web.cyl(0.36, 1.1, 0, 0, 0, mat.paper, { axis: "z", sides: 40 });
    web.cyl(0.07, 1.35, 0, 0, 0, mat.dark, { axis: "z" });
    web.box(0.02, 0.05, 1.11, 0.355, 0, 0, mat.steel, 0.004);
    k.spin(web.root, -1, "z");
    k.box(0.42, 0.7, 1.15, 1, 0, 0, mat.deep);
    k.flow(3, [0.82, 1.05, 0], [1.05, 0.72, 0], (item) => {
      item.box(0.34, 0.015, 0.95, 0, 0, 0, mat.paper, 0.004);
      for (const [z, m] of [[-0.25, mat.liquid], [0, mat.red], [0.25, mat.yellow]] as const) item.box(0.2, 0.01, 0.16, 0, 0.012, z, m, 0.003);
    }, 6);
    k.box(0.36, 0.05, 0.98, 1, 0.7, 0, mat.paper, 0.01);
  },
} satisfies Models;
