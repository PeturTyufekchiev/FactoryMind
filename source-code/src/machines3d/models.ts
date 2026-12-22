import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MachineVisual } from "../domain/simulation";
import { Kit, LOOP_SECONDS, mat, PLATE } from "./kit";
import { clayAndGlass } from "./kinds/clay-glass";
import { electronics } from "./kinds/electronics";
import { foodAndPackaging } from "./kinds/food-packaging";
import { handlingAndUtilities } from "./kinds/handling-utilities";
import { workshop } from "./kinds/workshop";

/**
 * One schematic model per machine kind. They show what a station does; they are
 * not manufacturer CAD. Material flows along x, and +x and +z face the viewer.
 * After a change run scripts/render-machines.mjs to redraw the pictures.
 */
export const models: Record<MachineVisual, (k: Kit) => void> = {
  ...clayAndGlass,
  ...electronics,
  ...foodAndPackaging,
  ...handlingAndUtilities,
  ...workshop,
};

export interface BuiltMachine {
  object: THREE.Group;
  /** Poses the machine at a time in seconds. */
  pose: (seconds: number) => void;
}

/** A machine on its plate, standing on y = 0. */
export function buildMachine(visual: MachineVisual): BuiltMachine {
  return build((base) => {
    base.box(PLATE, 0.1, PLATE, 0, 0, 0, mat.plate, 0.05);
    const kit = base.part(0, 0.1, 0);
    models[visual](kit);
  });
}

/** A conveyor along x between two machines, with totes riding on it while `loaded`. */
export function buildBelt(length: number, loaded: boolean): BuiltMachine {
  return build((k) => {
    k.belt(length, 0.5, 0, 0.44);
    if (!loaded) return;
    const from = -length / 2 + 0.2,
      totes = Math.max(1, Math.round(length / 0.9));
    k.flow(totes, [from, 0.5, 0], [-from, 0.5, 0], (tote) => {
      tote.box(0.32, 0.17, 0.26, 0, 0, 0, mat.teal, 0.02);
      tote.box(0.35, 0.03, 0.29, 0, 0.16, 0, mat.teal, 0.012);
      tote.chip(0.28, 0.012, 0.22, 0, 0.188, 0, mat.dark);
      tote.chip(0.12, 0.05, 0.27, 0, 0.09, 0, mat.paper);
    }, 2);
  });
}

function build(make: (kit: Kit) => void): BuiltMachine {
  const object = new THREE.Group();
  const kit = new Kit(object);
  make(kit);
  const pose = (seconds: number) => {
    const phase = (((seconds / LOOP_SECONDS) % 1) + 1) % 1;
    for (const tick of kit.ticks) tick(phase);
  };
  joinStill(object, pose);
  return { object, pose };
}

/**
 * Joins parts that never move against each other into one shape per material, so a
 * whole line stays quick to draw. Parts that the animation moves or hides stay as they are.
 */
function joinStill(object: THREE.Group, pose: (seconds: number) => void) {
  const nodes: THREE.Object3D[] = [];
  object.traverse((node) => nodes.push(node));
  const first = new Map<THREE.Object3D, THREE.Matrix4>();
  const free = new Set<THREE.Object3D>([object]);
  for (let i = 0; i < 60; i++) {
    pose((i / 60) * LOOP_SECONDS);
    for (const node of nodes) {
      node.updateMatrix();
      const before = first.get(node);
      if (!before) first.set(node, node.matrix.clone());
      if (!node.visible || (before && !before.equals(node.matrix))) free.add(node);
    }
  }
  pose(0);
  const groups = new Map<THREE.Object3D, Map<string, THREE.Mesh[]>>();
  const place = new Map<THREE.Mesh, THREE.Matrix4>();
  for (const node of nodes) {
    if (!(node instanceof THREE.Mesh) || free.has(node)) continue;
    const at = node.matrix.clone();
    let root = node.parent!;
    for (; !free.has(root); root = root.parent!) at.premultiply(root.matrix);
    place.set(node, at);
    const byLook = groups.get(root) ?? new Map<string, THREE.Mesh[]>();
    groups.set(root, byLook);
    const look = `${(node.material as THREE.Material).uuid}/${node.castShadow}`;
    byLook.set(look, [...(byLook.get(look) ?? []), node]);
  }
  for (const [root, byLook] of groups)
    for (const parts of byLook.values()) {
      const joined = new THREE.Mesh(
        mergeGeometries(
          parts.map((part) => {
            const flat = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
            part.geometry.dispose();
            return flat.applyMatrix4(place.get(part)!);
          }),
        ),
        parts[0].material,
      );
      joined.castShadow = parts[0].castShadow;
      joined.receiveShadow = parts[0].receiveShadow;
      for (const part of parts) part.removeFromParent();
      root.add(joined);
    }
}
