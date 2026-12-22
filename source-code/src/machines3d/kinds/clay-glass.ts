import { keys, mat, swing, type Models } from "../kit";

/** Ceramics, bricks and glass. */
export const clayAndGlass = {
  kiln(k) {
    k.shine(1.12, 0.6, 0, 1.2);
    k.pipe([[-0.92, 0.32, 0.95], [0.92, 0.32, 0.95]], 0.035, mat.yellow);
    for (const x of [-0.35, 0.35]) k.pipe([[x, 0.32, 0.95], [x, 0.5, 0.95], [x, 0.58, 0.84]], 0.022, mat.steel);
    k.box(2.1, 0.22, 1.7, 0, 0, 0, mat.deep);
    k.box(2, 1.2, 1.6, 0, 0.22, 0, mat.brick, 0.02);
    const roof = k.cyl(0.8, 1.98, 0, 1.38, 0, mat.brick, { axis: "x", sides: 40 });
    roof.scale.x = 0.55;
    for (const x of [-0.7, 0, 0.7]) {
      const band = k.ring(0.81, 0.035, x, 1.38, 0, mat.dark, "x");
      band.scale.y = 0.56;
      for (const z of [-0.81, 0.81]) k.box(0.07, 1.2, 0.05, x, 0.2, z, mat.dark, 0.01);
    }
    // Glowing mouth with bricks entering.
    k.box(0.06, 0.95, 1, 1, 0.24, 0, mat.dark);
    const fire = k.box(0.04, 0.8, 0.84, 1.02, 0.28, 0, mat.hot, 0.01);
    const core = k.box(0.03, 0.42, 0.6, 1.04, 0.28, 0, mat.glow, 0.01);
    k.anim((p) => {
      core.scale.y = 0.85 + 0.25 * swing(p, 3);
      core.position.y = 0.28 + 0.21 * core.scale.y;
      fire.scale.z = 0.97 + 0.03 * swing(p, 5);
    });
    for (const x of [-0.35, 0.35]) {
      k.box(0.34, 0.34, 0.05, x, 0.55, 0.8, mat.dark);
      const eye = k.box(0.2, 0.2, 0.03, x, 0.62, 0.825, mat.hot, 0.01);
      k.anim((p) => eye.scale.setScalar(0.9 + 0.15 * swing(p + (x > 0 ? 0.3 : 0), 2)));
    }
    k.box(0.42, 0.3, 0.42, -0.6, 1.62, -0.25, mat.brick);
    k.cyl(0.17, 1.15, -0.6, 1.85, -0.25, mat.steel, { top: 0.14 });
    k.ring(0.16, 0.035, -0.6, 2.95, -0.25, mat.dark);
    k.steam(-0.6, 3, -0.25, 0.15);
  },

  extruder(k) {
    k.motor(0.46, 0.15, -0.82, 1.39, -0.12, mat.body);
    k.bolts(10, 0.32, 0.61, 0.85, 0, "x");
    k.vents(4, 0.4, 0.3, 0.09, 0.402);
    k.box(2.1, 0.34, 0.8, -0.05, 0, 0, mat.deep);
    k.box(0.7, 0.85, 0.8, -0.75, 0.34, 0, mat.body, 0.08);
    const wheel = k.part(-0.75, 0.85, 0.44);
    wheel.cyl(0.28, 0.08, 0, 0, 0, mat.dark, { axis: "z" });
    for (let i = 0; i < 3; i++) {
      const spoke = wheel.box(0.07, 0.48, 0.03, 0, -0.24, 0.05, mat.yellow, 0.01);
      spoke.position.y = 0;
      spoke.rotation.z = (i * Math.PI) / 3;
    }
    k.spin(wheel.root, -2, "z");
    k.cyl(0.36, 1.05, 0.1, 0.85, 0, mat.steel, { axis: "x" });
    for (const x of [-0.3, 0.05, 0.4]) k.ring(0.37, 0.03, x, 0.85, 0, mat.deep, "x");
    k.cyl(0.36, 0.28, 0.74, 0.85, 0, mat.deep, { axis: "x", top: 0.24 });
    // Hopper with clay sinking in it.
    k.cyl(0.24, 0.5, -0.12, 1.15, 0, mat.steel, { top: 0.52, sides: 4 }).rotation.y = Math.PI / 4;
    k.cyl(0.46, 0.01, -0.12, 1.645, 0, mat.dark, { sides: 4 }).rotation.y = Math.PI / 4;
    for (let i = 0; i < 5; i++) {
      const lump = k.ball(0.15, 0, 0, 0, mat.clay);
      k.anim((p) => {
        const at = (p * 2 + i / 5) % 1;
        lump.position.set(-0.12 + Math.cos(i * 2.6) * 0.16, 1.95 - at * 0.45, Math.sin(i * 2.6) * 0.16);
        lump.scale.setScalar(Math.max(0.001, Math.min(1, at * 6)));
      });
    }
    // The column leaves the die; the marks show it moving.
    k.belt(0.5, 0.68, 0, 0.5, 0.95);
    k.box(0.34, 0.32, 0.36, 1.02, 0.69, 0, mat.clay, 0.02);
    k.flow(2, [0.88, 0.68, 0], [1.18, 0.68, 0], (item) => item.box(0.02, 0.34, 0.38, 0, 0, 0, mat.brick, 0.005), 2);
    k.panel(0.75, 0.85, 1.15);
  },

  cutter(k) {
    k.chip(0.346, 0.07, 1.206, 0.08, 1.8, 0, mat.hazard);
    k.motor(0.4, 0.12, 0.62, 0.36, 0.42, mat.body);
    k.belt(2.3, 0.6, 0, 0.56);
    k.box(1.2, 0.34, 0.4, -0.55, 0.6, 0, mat.clay, 0.02);
    k.flow(3, [0.2, 0.6, 0], [1.15, 0.6, 0], (item) => item.box(0.22, 0.34, 0.4, 0, 0, 0, mat.clay, 0.02), 4);
    for (const z of [-0.48, 0.48]) k.box(0.2, 1.75, 0.16, 0.08, 0, z, mat.body);
    k.box(0.34, 0.26, 1.2, 0.08, 1.75, 0, mat.yellow, 0.06);
    const blade = k.part(0.08, 1.1, 0);
    blade.box(0.12, 0.1, 0.8, 0, 0.36, 0, mat.deep);
    blade.box(0.03, 0.38, 0.72, 0, 0, 0, mat.steel, 0.01);
    blade.cyl(0.05, 0.6, 0, 0.46, 0, mat.steel);
    k.anim((p) => (blade.root.position.y = 1.15 - 0.52 * swing(p, 4) ** 2));
    k.panel(-0.7, 0.9, 1.15);
  },

  dryer(k) {
    k.door(0.62, 1.15, 0.42, 0.13, 0.852);
    k.tower(0.7, 1.56, 0.7);
    k.pipe([[-0.95, 1.66, -0.62], [0.72, 1.66, -0.62], [0.72, 1.5, -0.62]], 0.07, mat.steel);
    k.box(1.95, 1.5, 1.7, -0.12, 0, 0, mat.shell, 0.05);
    k.box(1.99, 0.14, 1.74, -0.12, 1.42, 0, mat.body);
    k.box(0.05, 1.12, 1.1, 0.86, 0.1, 0, mat.dark);
    for (let i = 0; i < 3; i++) k.box(0.05, 0.9, 0.05, -0.95 + i * 0.32, 0.3, 0.86, mat.body, 0.01);
    // A trolley of bricks rolls out of the chamber and back in.
    const cart = k.part(0.8, 0.08, 0);
    cart.box(0.5, 0.06, 0.95, 0, 0.1, 0, mat.deep);
    for (const z of [-0.35, 0.35]) cart.cyl(0.07, 0.06, 0.12, 0.06, z, mat.dark, { axis: "z" });
    for (const y of [0.16, 0.44, 0.72]) {
      cart.box(0.46, 0.03, 0.92, 0, y, 0, mat.steel, 0.01);
      for (const z of [-0.29, 0, 0.29]) cart.box(0.34, 0.16, 0.2, 0, y + 0.03, z, mat.clay, 0.02);
    }
    k.anim((p) => (cart.root.position.x = keys(p, [[0, 0.62], [0.35, 0.92], [0.65, 0.92], [1, 0.62]])));
    for (const x of [-0.65, 0.4]) {
      k.cyl(0.34, 0.16, x, 1.56, 0, mat.deep);
      const fan = k.part(x, 1.73, 0);
      for (let i = 0; i < 4; i++) {
        const blade = fan.box(0.58, 0.025, 0.12, 0, 0, 0, mat.steel, 0.01);
        blade.rotation.y = (i * Math.PI) / 4;
      }
      fan.cyl(0.08, 0.07, 0, 0, 0, mat.yellow);
      k.spin(fan.root, 3);
      k.steam(x, 1.8, 0, 0.13);
    }
  },

  furnace(k) {
    k.shine(1.05, 0.75, 0, 0.8);
    for (const x of [-0.75, -0.25, 0.25, 0.65]) for (const y of [0.4, 1.2]) k.chip(0.04, 0.04, 0.03, x, y, 0.755, mat.steel);
    k.box(2, 0.3, 1.7, 0, 0, 0, mat.dark);
    k.box(1.7, 0.9, 1.4, -0.05, 0.3, 0, mat.shell, 0.03);
    for (const x of [-0.75, -0.25, 0.25, 0.65]) k.box(0.08, 1.2, 1.5, x, 0.15, 0, mat.deep, 0.01);
    const crown = k.cyl(0.71, 1.66, -0.05, 1.2, 0, mat.brick, { axis: "x", sides: 40 });
    crown.scale.x = 0.55;
    // Burner ports along the side.
    for (const [i, x] of [-0.5, 0, 0.45].entries()) {
      k.cyl(0.13, 0.12, x, 0.8, 0.74, mat.dark, { axis: "z" });
      const eye = k.cyl(0.095, 0.03, x, 0.8, 0.81, mat.hot, { axis: "z" });
      k.anim((p) => eye.scale.set(0.8 + 0.25 * swing(p + i / 3, 2), 1, 0.8 + 0.25 * swing(p + i / 3, 2)));
      k.pipe([[x, 0.8, 0.8], [x, 0.8, 1], [x, 0.36, 1]], 0.03, mat.copper, 0.08);
    }
    k.pipe([[-0.8, 0.36, 1], [0.75, 0.36, 1]], 0.045, mat.copper);
    // Molten glass runs from the throat in a bright ribbon.
    k.box(0.3, 0.42, 0.62, 0.9, 0.3, 0, mat.dark);
    k.box(0.34, 0.04, 0.3, 0.95, 0.72, 0, mat.hot, 0.01);
    k.flow(4, [0.8, 0.745, 0], [1.1, 0.745, 0], (item) => item.box(0.05, 0.02, 0.28, 0, 0, 0, mat.glow, 0.005), 4);
    k.box(0.4, 0.5, 0.4, -0.62, 1.45, -0.3, mat.brick);
    k.cyl(0.16, 1, -0.62, 1.95, -0.3, mat.steel, { top: 0.13 });
    k.steam(-0.62, 2.95, -0.3, 0.14);
  },

  forming(k) {
    k.chip(2.206, 0.05, 0.606, 0, 2.33, -0.15, mat.hazard);
    k.pipe([[-0.95, 2.52, -0.3], [0.95, 2.52, -0.3], [0.95, 2.52, -0.42], [0.95, 0.6, -0.5]], 0.045, mat.copper);
    k.vents(5, 0.5, -0.5, 0.12, 0.352);
    k.door(0.6, 0.38, 0.45, 0.06, 0.352);
    k.box(2.1, 0.5, 1, 0, 0, -0.15, mat.deep);
    k.box(2.2, 0.16, 0.6, 0, 2.3, -0.15, mat.yellow);
    for (const x of [-1, 1]) k.box(0.14, 2.3, 0.5, x, 0, -0.15, mat.body);
    // Four sections: a gob drops, the mould closes, a jar is left standing.
    [-0.66, -0.22, 0.22, 0.66].forEach((x, i) => {
      k.cyl(0.11, 0.3, x, 2.02, -0.15, mat.steel, { top: 0.15 });
      const gob = k.ball(0.075, x, 1.9, -0.15, mat.hot);
      gob.scale.y = 1.5;
      const jar = k.part(x, 0.5, -0.15);
      jar.cyl(0.11, 0.3, 0, 0, 0, mat.glow, { sides: 20 });
      jar.cyl(0.075, 0.08, 0, 0.3, 0, mat.glow, { sides: 20 });
      const halves = [-1, 1].map((s) => k.box(0.17, 0.5, 0.3, x, 0.5, -0.15, s < 0 ? mat.body : mat.steel, 0.02));
      k.anim((p) => {
        const at = (p * 2 + i / 4) % 1;
        gob.visible = at < 0.3;
        gob.position.y = 1.95 - Math.min(1, at / 0.28) ** 2 * 1.1;
        const open = at < 0.3 ? 1 : keys(at, [[0.3, 1], [0.4, 0], [0.7, 0], [0.8, 1]]);
        halves.forEach((half, side) => (half.position.x = x + (side ? 1 : -1) * (0.09 + open * 0.035)));
        halves.forEach((half, side) => (half.position.z = -0.15 - open * 0.3 + side * 0));
        jar.root.visible = at > 0.6 && at < 0.97;
      });
    });
    k.belt(2.3, 0.42, 0.72, 0.34);
    k.flow(5, [-1.1, 0.42, 0.72], [1.1, 0.42, 0.72], (item) => {
      item.cyl(0.11, 0.3, 0, 0, 0, mat.hot, { sides: 20 });
      item.cyl(0.075, 0.08, 0, 0.3, 0, mat.hot, { sides: 20 });
    }, 2);
  },

  lehr(k) {
    k.shine(0.62, 0.7, 0, 0.9, "#ff8a3c", 0.35);
    k.vents(3, 0.24, 0.32, 0.5, 0.63);
    k.belt(2.36, 0.46, 0, 0.95);
    k.box(1.5, 0.75, 1.25, -0.2, 0.4, 0, mat.shell, 0.05);
    k.box(1.54, 0.12, 1.29, -0.2, 1.1, 0, mat.body);
    k.box(0.03, 0.42, 0.95, 0.56, 0.48, 0, mat.hot, 0.01);
    // Cooler and cooler zones towards the exit.
    [mat.hot, mat.glow, mat.yellow].forEach((m, i) => {
      k.box(0.34, 0.12, 0.03, -0.68 + i * 0.46, 0.74, 0.63, m, 0.01);
      k.cyl(0.1, 0.55, -0.68 + i * 0.46, 1.2, -0.25, mat.steel);
      const fan = k.part(-0.68 + i * 0.46, 1.24, 0.25);
      fan.cyl(0.17, 0.08, 0, 0, 0, mat.deep);
      for (const turn of [0, 1]) fan.box(0.3, 0.02, 0.07, 0, 0.09, 0, mat.steel, 0.005).rotation.y = (turn * Math.PI) / 2;
      k.spin(fan.root, 3);
    });
    k.flow(5, [-1.15, 0.46, 0], [1.15, 0.46, 0], (item) => {
      for (const z of [-0.3, 0, 0.3]) {
        item.cyl(0.11, 0.26, 0, 0, z, mat.glass, { sides: 20 });
        item.cyl(0.08, 0.07, 0, 0.26, z, mat.glass, { sides: 20 });
        item.cyl(0.085, 0.02, 0, 0.33, z, mat.shell, { sides: 20 });
      }
    });
  },

  silo(k) {
    k.ladder(0.72, -0.12, 0.15, 2.7);
    k.bolts(20, 0.69, 0, 1.03, 0, "y", true);
    k.bolts(20, 0.69, 0, 2.67, 0, "y", true);
    k.motor(0.4, 0.11, -0.72, 0.17, 0.48, mat.body);
    for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]])
      k.box(0.09, 0.95, 0.09, x, 0, z, mat.deep);
    k.cyl(0.14, 0.5, 0, 0.5, 0, mat.body, { top: 0.66 });
    k.cyl(0.66, 1.65, 0, 1, 0, mat.shell, { sides: 48 });
    for (const y of [1.05, 1.5, 1.95, 2.4]) k.ring(0.665, 0.022, 0, y, 0, mat.steel);
    k.cyl(0.66, 0.26, 0, 2.65, 0, mat.body, { top: 0.14, sides: 48 });
    // Level gauge on the side that faces the viewer.
    k.box(0.14, 1.3, 0.06, 0.47, 1.18, 0.47, mat.dark).rotation.y = Math.PI / 4;
    const level = k.box(0.08, 1.2, 0.07, 0.48, 1.23, 0.48, mat.teal, 0.01);
    level.rotation.y = Math.PI / 4;
    k.anim((p) => {
      const h = 0.35 + 0.6 * swing(p);
      level.scale.y = h;
      level.position.y = 1.23 + 0.6 * h;
    });
    // Sand falls on the belt below.
    for (let i = 0; i < 5; i++) {
      const grain = k.ball(0.05, 0, 0.5, 0, mat.wood);
      k.anim((p) => (grain.position.y = 0.55 - ((p * 6 + i / 5) % 1) * 0.33));
    }
    k.belt(2.2, 0.2, 0, 0.42);
    k.flow(6, [0, 0.2, 0], [1.05, 0.2, 0], (item) => item.ball(0.13, 0, 0.02, 0, mat.wood), 4);
    k.pipe([[-0.85, 0, -0.75], [-0.85, 3, -0.75], [0, 3, 0], [0, 2.85, 0]], 0.06, mat.steel);
  },
} satisfies Models;
