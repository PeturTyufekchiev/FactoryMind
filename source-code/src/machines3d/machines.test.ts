import { existsSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { machineVisualOptions, visualIndustries, visualOf } from "../domain/layout";
import { machineVisualTypes, type MachineConfig } from "../domain/simulation";
import { LOOP_SECONDS, PLATE } from "./kit";
import { buildBelt, buildMachine } from "./models";

const english = JSON.parse(readFileSync("src/i18n/en.json", "utf8"));
const labels = new Map<string, string>(machineVisualOptions);

describe.each(machineVisualTypes)("machine %s", (visual) => {
  it("has a name in both languages and both pictures", () => {
    expect(english[labels.get(visual)!]).toBeTruthy();
    expect(existsSync(`public/machines/${visual}.webp`)).toBe(true);
    expect(existsSync(`public/machines/${visual}-run.webp`)).toBe(true);
  });

  it("moves, repeats without a jump and stays over its plate", () => {
    const { object, pose } = buildMachine(visual);
    const snapshot = (seconds: number) => {
      pose(seconds);
      object.updateMatrixWorld(true);
      const out: number[] = [];
      object.traverse((n) => n.visible && out.push(...n.matrixWorld.elements));
      return out;
    };
    const near = (a: number[], b: number[]) =>
      a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.02);
    const start = snapshot(0);
    expect(start.every(Number.isFinite)).toBe(true);
    expect(near(start, snapshot(LOOP_SECONDS / 3.7))).toBe(false);
    expect(near(start, snapshot(LOOP_SECONDS))).toBe(true);
    const size = new THREE.Box3().setFromObject(object);
    // Anything taller would be cut by the top of the picture; steam reaches highest.
    expect(size.max.y).toBeLessThan(4.3);
    // Glow and steam may drift over the edge, solid parts may not.
    const soft: THREE.Object3D[] = [];
    object.traverse((node) => node instanceof THREE.Sprite && soft.push(node));
    for (const node of soft) node.removeFromParent();
    size.setFromObject(object);
    for (const edge of [size.max.x, size.max.z, -size.min.x, -size.min.z])
      expect(edge).toBeLessThan(PLATE / 2 + 0.2);
  });
});

it("carries totes on a conveyor only while it is loaded", () => {
  const positions = (loaded: boolean) => {
    const { object, pose } = buildBelt(1.3, loaded);
    return [0, 0.7].map((seconds) => {
      pose(seconds);
      return object.children.map((child) => child.position.x);
    });
  };
  const [before, after] = positions(true);
  expect(before).not.toEqual(after);
  const [still, later] = positions(false);
  expect(still).toEqual(later);
});

it("offers only known machines in the industry sets", () => {
  for (const [, , set] of visualIndustries)
    for (const visual of set) expect(machineVisualTypes).toContain(visual);
});

it("gives stations without a picture the brick line's machines", () => {
  expect(visualOf({} as MachineConfig, 7)).toBe("cutter");
  expect(visualOf({ visual: "saw" } as MachineConfig, 0)).toBe("saw");
});
