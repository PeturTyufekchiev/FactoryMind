import { keys, mat, swing, type Models } from "../kit";

/** Moving, storing, checking and supplying energy. */
export const handlingAndUtilities = {
  robot(k) {
    k.bolts(10, 0.46, -0.35, 0.15, -0.35);
    k.pipe([[-0.75, 0.05, -0.35], [-1, 0.05, -0.5], [-1.05, 0.05, -1.05]], 0.035, mat.dark);
    k.cyl(0.52, 0.14, -0.35, 0, -0.35, mat.dark);
    k.cyl(0.4, 0.26, -0.35, 0.14, -0.35, mat.deep);
    // Pick on the right, turn, place on the left.
    const turn = k.part(-0.35, 0.4, -0.35);
    turn.cyl(0.34, 0.3, 0, 0, 0, mat.yellow);
    turn.box(0.42, 0.42, 0.5, 0, 0.2, 0, mat.yellow, 0.1);
    const lower = turn.part(0, 0.5, 0);
    lower.cyl(0.2, 0.56, 0, 0, 0, mat.dark, { axis: "z" });
    lower.box(0.24, 1.25, 0.3, 0, 0, 0, mat.yellow, 0.1);
    const upper = lower.part(0, 1.25, 0);
    for (const [on, r] of [[lower, 0.13], [upper, 0.11]] as const) {
      on.cyl(r, 0.6, 0, 0, 0, mat.steel, { axis: "z" });
      on.bolts(6, r * 0.75, 0, 0, 0.305, "z");
    }
    upper.pipe([[-0.32, 0.1, 0.08], [0.1, 0.24, 0.12], [0.7, 0.2, 0.12], [1, 0.08, 0.08]], 0.024, mat.dark);
    lower.pipe([[-0.14, 0.05, 0.08], [-0.24, 0.6, 0.1], [-0.2, 1.2, 0.08]], 0.024, mat.dark);
    upper.cyl(0.17, 0.5, 0, 0, 0, mat.dark, { axis: "z" });
    upper.box(1.1, 0.2, 0.24, 0.45, -0.1, 0, mat.yellow, 0.08);
    upper.box(0.4, 0.24, 0.3, -0.18, -0.12, 0, mat.yellow, 0.08);
    const wrist = upper.part(1.02, 0, 0);
    wrist.cyl(0.11, 0.3, 0, 0, 0, mat.dark, { axis: "z" });
    wrist.cyl(0.07, 0.2, 0, -0.26, 0, mat.steel);
    wrist.box(0.1, 0.06, 0.4, 0, -0.32, 0, mat.dark);
    const jaws = [-1, 1].map((s) => wrist.box(0.1, 0.24, 0.05, 0, -0.54, s * 0.17, mat.steel));
    const held = wrist.box(0.28, 0.24, 0.28, 0, -0.6, 0, mat.carton);
    const pickAt = 0.72,
      placeAt = -Math.PI / 2 - 0.0;
    const pose = (p: number) => {
      // 0 = arm up, 1 = arm down on the part.
      const down = p < 0.5
        ? keys(p, [[0, 0], [0.1, 1], [0.16, 1], [0.26, 0]])
        : keys(p, [[0.5, 0], [0.6, 1], [0.66, 1], [0.76, 0]]);
      turn.root.rotation.y = keys(p, [[0, pickAt - 0.72], [0.26, 0], [0.5, placeAt], [0.76, placeAt], [1, 0]]);
      const a = -0.18 - down * 0.32,
        b = -0.12 - down * 0.16;
      lower.root.rotation.z = a;
      upper.root.rotation.z = b;
      wrist.root.rotation.z = -a - b;
      const holding = p > 0.13 && p < 0.63;
      held.visible = holding;
      jaws.forEach((jaw, i) => (jaw.position.z = (i ? 1 : -1) * (holding ? 0.165 : 0.23)));
    };
    k.anim(pose);
    // Infeed table on +x, pallet on +z.
    k.box(0.62, 0.62, 0.7, 0.9, 0, -0.35, mat.body);
    k.box(0.66, 0.05, 0.74, 0.9, 0.62, -0.35, mat.steel);
    const waiting = k.box(0.28, 0.24, 0.28, 0.9, 0.67, -0.35, mat.carton);
    k.box(0.8, 0.1, 0.62, -0.35, 0, 0.88, mat.wood, 0.01);
    for (const x of [-0.55, -0.15]) k.box(0.28, 0.24, 0.28, x, 0.1, 0.88, mat.carton);
    const placed = k.box(0.28, 0.24, 0.28, -0.35, 0.34, 0.88, mat.carton);
    k.anim((p) => {
      waiting.visible = p <= 0.13 || p > 0.8;
      waiting.position.x = 0.9;
      waiting.scale.setScalar(p > 0.8 ? Math.min(1, (p - 0.8) * 10) : 1);
      placed.visible = p >= 0.63;
      placed.scale.setScalar(p > 0.94 ? Math.max(0.01, (1 - p) * 16) : 1);
    });
  },

  conveyor(k) {
    k.motor(0.52, 0.16, 0.35, 0.42, 0.62, mat.body);
    k.box(0.24, 0.24, 0.2, 0.72, 0.3, 0.6, mat.deep, 0.03);
    k.belt(2.36, 0.75, 0, 0.75);
    for (let i = 0; i < 9; i++) {
      const roller = k.part(-1.04 + i * 0.26, 0.745, 0);
      roller.cyl(0.055, 0.72, 0, 0, 0, mat.steel, { axis: "z", sides: 16 });
      roller.box(0.02, 0.02, 0.7, 0.05, -0.01, 0, mat.dark, 0.004);
      k.spin(roller.root, -4, "z");
    }
    k.flow(3, [-1.05, 0.81, 0], [1.05, 0.81, 0], (item) => {
      item.box(0.42, 0.36, 0.46, 0, 0, 0, mat.carton, 0.015);
      item.box(0.43, 0.012, 0.08, 0, 0.352, 0, mat.paper, 0.003);
    }, 1);
    for (const z of [-0.46, 0.46]) k.box(2.3, 0.05, 0.04, 0, 0.98, z, mat.yellow, 0.01);
    for (const x of [-1, 0, 1]) for (const z of [-0.46, 0.46]) k.box(0.04, 0.3, 0.05, x, 0.7, z, mat.deep, 0.01);
  },

  mixer(k) {
    k.motor(0.6, 0.21, 0, 2.24, 0, mat.body, "y");
    k.bolts(16, 0.78, 0, 1.755, 0, "y", true);
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) k.box(0.1, 0.7, 0.1, x, 0, z, mat.deep);
    k.cyl(0.2, 0.35, 0, 0.35, 0, mat.steel, { top: 0.74, sides: 48 });
    // A sight-glass section shows the paddles at work.
    k.cyl(0.74, 0.22, 0, 0.7, 0, mat.steel, { sides: 48 });
    k.cyl(0.7, 0.42, 0, 0.92, 0, mat.brew, { sides: 48 });
    k.cyl(0.735, 0.7, 0, 0.92, 0, mat.glass, { sides: 48 });
    k.ring(0.74, 0.04, 0, 0.92, 0, mat.body);
    k.ring(0.74, 0.04, 0, 1.62, 0, mat.body);
    k.cyl(0.76, 0.12, 0, 1.62, 0, mat.steel, { sides: 48 });
    k.cyl(0.76, 0.2, 0, 1.74, 0, mat.steel, { top: 0.26, sides: 48 });
    const shaft = k.part(0, 1.2, 0);
    shaft.cyl(0.05, 0.9, 0, -0.1, 0, mat.dark);
    for (const a of [0, 1, 2]) {
      const paddle = shaft.part();
      paddle.box(0.5, 0.26, 0.05, 0.32, 0, 0, mat.yellow, 0.02).rotation.x = 0.5;
      paddle.root.rotation.y = (a * Math.PI * 2) / 3;
    }
    k.spin(shaft.root, 3);
    k.pipe([[0.5, 1.78, -0.3], [0.5, 2.35, -0.3], [1, 2.35, -0.75], [1, 0, -0.75]], 0.06, mat.steel);
    k.panel(-0.9, 0.9, 1.1);
  },

  tank(k) {
    k.bolts(18, 0.775, 0, 2.12, 0, "y", true);
    k.bolts(8, 0.17, 0, 2.47, 0);
    k.ring(0.6, 0.014, 0, 2.62, 0, mat.yellow);
    for (let i = 0; i < 8; i++) k.cyl(0.012, 0.42, Math.cos(i * 0.785) * 0.6, 2.2, Math.sin(i * 0.785) * 0.6, mat.yellow, { sides: 8 });
    for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]]) k.box(0.1, 0.5, 0.1, x, 0, z, mat.deep);
    k.cyl(0.3, 0.25, 0, 0.3, 0, mat.steel, { top: 0.75, sides: 48 });
    k.cyl(0.75, 1.55, 0, 0.55, 0, mat.steel, { sides: 48 });
    k.cyl(0.75, 0.25, 0, 2.1, 0, mat.steel, { top: 0.25, sides: 48 });
    for (const y of [0.8, 1.9]) k.ring(0.755, 0.03, 0, y, 0, mat.body);
    k.cyl(0.2, 0.1, 0, 2.35, 0, mat.dark);
    // Level glass, rising and falling.
    const gauge = k.part(0.54, 0.85, 0.54);
    gauge.cyl(0.075, 1, 0, 0, 0, mat.glass);
    for (const y of [-0.04, 0.98]) gauge.cyl(0.1, 0.06, 0, y, 0, mat.dark);
    const level = gauge.cyl(0.055, 1, 0, 0, 0, mat.liquid);
    k.anim((p) => {
      level.scale.y = 0.25 + 0.6 * swing(p);
      level.position.y = level.scale.y / 2;
    });
    // Ladder and outlet.
    k.ladder(0.82, -0.17, 0, 2.2);
    k.pipe([[0, 0.35, 0.1], [0, 0.18, 0.4], [-0.3, 0.18, 1.1]], 0.07, mat.steel);
    const valve = k.part(-0.15, 0.36, 0.75);
    valve.ring(0.13, 0.022, 0, 0, 0, mat.red);
    valve.box(0.24, 0.02, 0.03, 0, -0.01, 0, mat.red, 0.005);
    valve.cyl(0.02, 0.18, 0, -0.18, 0, mat.dark);
    k.anim((p) => (valve.root.rotation.y = Math.PI * swing(p)));
  },

  inspection(k) {
    k.vents(5, 0.16, 0, 0.3, 0.572);
    k.pipe([[0.12, 1.8, 0.2], [0.4, 1.9, -0.3], [0.7, 1.75, -0.72]], 0.02, mat.dark);
    k.belt(2.36, 0.65, 0, 0.6);
    for (const z of [-0.5, 0.5]) k.box(0.28, 1.6, 0.14, 0, 0, z, mat.shell);
    k.box(0.4, 0.24, 1.2, 0, 1.6, 0, mat.shell, 0.06);
    k.box(0.24, 0.3, 0.24, 0, 1.32, 0, mat.dark);
    k.cyl(0.08, 0.1, 0, 1.24, 0, mat.liquid);
    k.ring(0.13, 0.03, 0, 1.25, 0, mat.glow);
    const beam = k.box(0.02, 0.012, 0.56, 0, 0.98, 0, mat.beam, 0.004);
    const cone = k.cyl(0.3, 0.55, 0, 0.67, 0, mat.scan, { top: 0.05 });
    cone.castShadow = false;
    k.anim((p) => (beam.position.x = -0.2 + 0.4 * swing(p, 4)));
    k.flow(4, [-1.1, 0.65, 0], [1.1, 0.65, 0], (item) => {
      item.box(0.3, 0.28, 0.3, 0, 0, 0, mat.body, 0.04);
      item.cyl(0.08, 0.03, 0, 0.27, 0, mat.yellow);
    }, 2);
    // Verdict lamp and its screen.
    k.box(0.05, 0.45, 0.05, 0.75, 1.3, -0.75, mat.dark);
    k.box(0.12, 1.3, 0.12, 0.75, 0, -0.75, mat.deep);
    k.box(0.6, 0.4, 0.06, 0.75, 1.6, -0.75, mat.dark);
    k.box(0.52, 0.32, 0.02, 0.75, 1.64, -0.71, mat.screen, 0.01);
    const lamp = k.ball(0.1, 0, 1.92, 0, mat.green);
    k.anim((p) => lamp.scale.setScalar(0.75 + 0.45 * (swing(p, 2) > 0.5 ? 1 : 0)));
  },

  compressor(k) {
    k.motor(0.56, 0.22, -0.5, 1.36, -0.08, mat.body, "z");
    for (const x of [-0.6, 0.6]) k.ring(0.425, 0.018, x, 0.62, 0, mat.steel, "x");
    // Air receiver on feet, motor and pump on top.
    k.cyl(0.42, 1.7, 0, 0.62, 0, mat.teal, { axis: "x", sides: 40 });
    for (const x of [-0.85, 0.85]) {
      const end = k.ball(0.42, x, 0.62, 0, mat.teal);
      end.scale.x = 0.45;
    }
    for (const x of [-0.6, 0.6]) k.box(0.12, 0.35, 0.7, x, 0, 0, mat.dark);
    k.box(1.6, 0.08, 0.7, 0, 1.02, 0, mat.deep);
    k.box(0.45, 0.4, 0.4, 0.45, 1.1, -0.08, mat.deep);
    for (const x of [0.33, 0.58]) {
      for (let i = 0; i < 5; i++) k.cyl(0.13, 0.03, x, 1.52 + i * 0.07, -0.08, mat.steel);
      k.cyl(0.09, 0.42, x, 1.5, -0.08, mat.steel);
    }
    const wheel = (x: number, r: number, turns: number) => {
      const w = k.part(x, 1.34, 0.32);
      w.ring(r, 0.035, 0, 0, 0, mat.dark, "z");
      w.cyl(0.06, 0.1, 0, 0, 0, mat.steel, { axis: "z" });
      for (const i of [0, 1, 2]) {
        const spoke = w.box(r * 2, 0.05, 0.03, 0, -0.025, 0, mat.yellow, 0.01);
        spoke.position.y = 0;
        spoke.rotation.z = (i * Math.PI) / 3;
      }
      k.spin(w.root, turns, "z");
    };
    wheel(0.45, 0.31, -3);
    wheel(-0.5, 0.15, -6);
    k.pipe([[-0.5, 1.5, 0.32], [0.45, 1.66, 0.32]], 0.018, mat.dark);
    k.pipe([[-0.5, 1.18, 0.32], [0.45, 1.02, 0.32]], 0.018, mat.dark);
    k.pipe([[0.58, 1.9, -0.08], [0.95, 1.9, -0.08], [0.95, 0.8, -0.08]], 0.035, mat.copper);
    // Pressure gauge.
    k.cyl(0.13, 0.06, 0, 0.8, 0.42, mat.shell, { axis: "z" });
    const hand = k.part(0, 0.8, 0.46);
    hand.box(0.02, 0.1, 0.01, 0, 0, 0, mat.red, 0.003);
    k.anim((p) => (hand.root.rotation.z = 1 - 1.8 * swing(p)));
  },

  generic(k) {
    k.vents(5, 0.34, 0.54, 0.3, 0.602);
    for (let i = 0; i < 6; i++) k.chip(0.012, 0.02, 0.7, 0.802, 0.4 + i * 0.07, 0, mat.dark);
    k.box(1.7, 0.25, 1.3, 0, 0, 0, mat.deep);
    k.box(1.6, 1.25, 1.2, 0, 0.25, 0, mat.shell, 0.08);
    k.box(1.62, 0.12, 1.22, 0, 1.2, 0, mat.teal);
    k.box(0.95, 0.75, 0.04, -0.2, 0.36, 0.6, mat.dark);
    // Two meshing gears stand for "some process".
    const gear = (x: number, y: number, r: number, teeth: number, turns: number, m: typeof mat.yellow, start = 0) => {
      const g = k.part(x, y, 0.65);
      g.cyl(r, 0.06, 0, 0, 0, m, { axis: "z" });
      g.cyl(r * 0.35, 0.08, 0, 0, 0, mat.dark, { axis: "z" });
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        const tooth = g.box(0.07, 0.06, 0.06, Math.cos(a) * r, 0, 0, m, 0.01);
        tooth.position.y = Math.sin(a) * r;
        tooth.rotation.z = a;
      }
      g.root.rotation.z = start;
      k.spin(g.root, turns, "z");
    };
    gear(-0.38, 0.74, 0.21, 12, 1, mat.yellow);
    gear(0.02, 0.74, 0.14, 8, -1.5 * 2, mat.steel, 0.2);
    k.box(0.36, 0.26, 0.03, 0.54, 0.8, 0.6, mat.screen, 0.01);
    for (const [i, m] of [mat.teal, mat.yellow, mat.red].entries()) k.box(0.07, 0.07, 0.04, 0.43 + i * 0.11, 0.6, 0.6, m, 0.01);
    for (const [i, m] of [mat.red, mat.yellow, mat.teal].entries()) k.cyl(0.07, 0.12, 0.5, 1.86 - i * 0.12, -0.3, m);
    k.cyl(0.03, 0.14, 0.5, 1.5, -0.3, mat.steel);
    k.cyl(0.24, 0.08, -0.35, 1.5, -0.1, mat.deep);
    const fan = k.part(-0.35, 1.6, -0.1);
    for (const i of [0, 1]) fan.box(0.42, 0.02, 0.1, 0, 0, 0, mat.steel, 0.008).rotation.y = (i * Math.PI) / 2;
    k.spin(fan.root, 3);
  },

  crusher(k) {
    k.motor(0.55, 0.18, 0.62, 0.24, -0.72, mat.body);
    k.chip(1.106, 0.08, 1.006, -0.35, 1.17, 0, mat.hazard);
    k.bolts(12, 0.44, -0.35, 0.8, 0.51, "z");
    k.box(1.2, 0.3, 1.1, -0.35, 0, 0, mat.deep);
    k.box(1.1, 0.95, 1, -0.35, 0.3, 0, mat.yellow, 0.05);
    k.cyl(0.48, 0.6, -0.35, 1.25, 0, mat.body, { top: 0.88, sides: 4 }).rotation.y = Math.PI / 4;
    k.cyl(0.8, 0.01, -0.35, 1.845, 0, mat.dark, { sides: 4 }).rotation.y = Math.PI / 4;
    const wheel = k.part(-0.35, 0.8, 0.56);
    wheel.cyl(0.38, 0.1, 0, 0, 0, mat.dark, { axis: "z" });
    wheel.cyl(0.08, 0.14, 0, 0, 0, mat.steel, { axis: "z" });
    for (const i of [0, 1]) {
      const bar = wheel.box(0.66, 0.08, 0.12, 0, 0, 0, mat.steel, 0.02);
      bar.position.y = 0;
      bar.rotation.z = (i * Math.PI) / 2;
    }
    k.spin(wheel.root, -3, "z");
    // Rocks tumble in, gravel comes out on the belt.
    for (let i = 0; i < 9; i++) {
      const rock = k.cyl(0.16, 0.24, 0, 0, 0, mat.stone, { sides: 5, top: 0.1 });
      const a = i * 2.4,
        r = 0.12 * Math.sqrt(i);
      k.anim((p) => {
        const at = (p + i / 9) % 1;
        rock.position.set(-0.35 + Math.cos(a) * r, 2 - at * 0.6 + Math.sin(p * Math.PI * 16 + i) * 0.015, Math.sin(a) * r);
        rock.rotation.set(i + at * 2, i * 2, i * 3);
        rock.scale.setScalar(Math.max(0.001, Math.min(1, at * 8)));
      });
    }
    const slope = k.part(0.62, 0.42, 0);
    slope.box(1.15, 0.08, 0.5, 0, -0.08, 0, mat.dark);
    for (const z of [-0.27, 0.27]) slope.box(1.15, 0.14, 0.04, 0, -0.08, z, mat.steel);
    slope.root.rotation.z = 0.3;
    slope.flow(8, [-0.5, 0, 0], [0.55, 0, 0], (item, i) => {
      for (const z of [-0.12, 0.02, 0.14]) item.ball(0.055, (i % 2) * 0.02, 0.03, z, mat.stone);
    }, 4);
    k.box(0.08, 0.5, 0.4, 0.95, 0, 0, mat.deep);
  },

  agv(k) {
    for (const x of [-0.95, 0.95]) for (const y of [0.3, 0.9, 1.5]) k.chip(0.075, 0.06, 0.075, x, y, -0.6, mat.steel);
    // Guide line on the floor; the cart drives along it and back.
    k.box(2.3, 0.012, 0.09, 0, 0, 0.1, mat.teal, 0.004);
    k.box(0.09, 0.012, 1.1, -0.7, 0, -0.4, mat.teal, 0.004);
    const cart = k.part(0, 0, 0.1);
    cart.box(1.2, 0.24, 0.85, 0, 0.1, 0, mat.yellow, 0.08);
    cart.box(1.22, 0.07, 0.87, 0, 0.17, 0, mat.dark, 0.03);
    cart.chip(1.205, 0.05, 0.855, 0, 0.28, 0, mat.hazard);
    cart.box(1, 0.05, 0.75, 0, 0.34, 0, mat.steel);
    cart.box(0.02, 0.08, 0.6, 0.6, 0.2, 0, mat.screen, 0.005);
    cart.cyl(0.08, 0.08, 0.5, 0.34, 0.33, mat.dark);
    for (const x of [-0.4, 0.4])
      for (const z of [-0.4, 0.4]) {
        const wheel = cart.part(x, 0.1, z);
        wheel.cyl(0.1, 0.09, 0, 0, 0, mat.dark, { axis: "z" });
        wheel.box(0.14, 0.03, 0.1, 0, -0.015, 0, mat.steel, 0.005);
        k.anim((p) => (wheel.root.rotation.z = -swing(p) * 5));
      }
    cart.box(0.85, 0.08, 0.7, -0.05, 0.39, 0, mat.wood, 0.01);
    for (const x of [-0.25, 0.15]) for (const z of [-0.17, 0.17]) cart.box(0.38, 0.32, 0.32, x, 0.47, z, mat.carton, 0.015);
    cart.box(0.38, 0.32, 0.32, -0.05, 0.79, 0, mat.carton, 0.015);
    k.anim((p) => (cart.root.position.x = -0.5 + swing(p)));
    // Storage rack behind it.
    for (const x of [-0.95, 0.95]) for (const z of [-1.05, -0.6]) k.box(0.07, 2, 0.07, x, 0, z, mat.body);
    for (const y of [0.55, 1.2, 1.85]) k.box(1.95, 0.06, 0.52, 0, y, -0.82, mat.red, 0.01);
    for (const [x, y] of [[-0.6, 0.61], [0.1, 0.61], [0.55, 0.61], [-0.3, 1.26], [0.6, 1.26], [-0.65, 1.91]])
      k.box(0.38, 0.36, 0.36, x, y, -0.82, mat.carton, 0.015);
  },

  boiler(k) {
    k.motor(0.5, 0.15, 0.35, 0.2, 0.88, mat.body);
    k.bolts(16, 0.55, 0.805, 0.95, 0, "x");
    k.shine(0.98, 0.85, 0, 0.6);
    k.pipe([[0.6, 0.2, 0.88], [0.72, 0.2, 0.75], [0.72, 0.5, 0.5]], 0.035, mat.steel);
    for (const x of [-0.6, 0.45]) k.box(0.18, 0.4, 1.1, x, 0, 0, mat.dark);
    k.cyl(0.62, 1.7, -0.1, 0.95, 0, mat.red, { axis: "x", sides: 48 });
    for (const x of [-0.93, -0.35, 0.2, 0.74]) k.ring(0.625, 0.03, x, 0.95, 0, mat.dark, "x");
    k.cyl(0.6, 0.06, 0.77, 0.95, 0, mat.deep, { axis: "x", sides: 48 });
    // Burner with a flame behind the sight glass.
    k.cyl(0.32, 0.08, 0.83, 0.85, 0, mat.dark, { axis: "x" });
    const flame = k.cyl(0.24, 0.04, 0.87, 0.85, 0, mat.hot, { axis: "x" });
    const core = k.cyl(0.13, 0.05, 0.88, 0.85, 0, mat.glow, { axis: "x" });
    k.anim((p) => {
      flame.scale.set(0.9 + 0.1 * swing(p, 5), 1, 0.88 + 0.12 * swing(p, 3));
      core.scale.set(0.7 + 0.5 * swing(p, 4), 1, 0.8 + 0.3 * swing(p, 7));
    });
    // Pressure gauge and water level on the side.
    k.cyl(0.15, 0.06, 0.48, 1.12, 0.62, mat.shell, { axis: "z" });
    const hand = k.part(0.48, 1.12, 0.66);
    hand.box(0.02, 0.12, 0.01, 0, 0, 0, mat.red, 0.003);
    k.anim((p) => (hand.root.rotation.z = 0.9 - 1.6 * swing(p)));
    k.box(0.1, 0.5, 0.06, -0.08, 0.75, 0.62, mat.dark);
    const water = k.box(0.05, 0.42, 0.07, -0.08, 0.79, 0.63, mat.liquid, 0.01);
    k.anim((p) => {
      water.scale.y = 0.5 + 0.4 * swing(p);
      water.position.y = 0.79 + 0.21 * water.scale.y;
    });
    k.cyl(0.2, 1.5, -0.65, 1.45, 0, mat.steel, { top: 0.17 });
    k.ring(0.18, 0.03, -0.65, 2.92, 0, mat.dark);
    k.steam(-0.65, 2.95, 0, 0.15);
    k.pipe([[0.1, 1.5, 0], [0.1, 1.95, 0], [0.1, 1.95, -0.9], [0.1, 0, -0.9]], 0.08, mat.copper, 0.2);
    k.cyl(0.06, 0.24, 0.45, 1.52, 0, mat.yellow);
  },
} satisfies Models;
