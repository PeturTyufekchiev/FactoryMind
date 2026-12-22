import * as THREE from "three";
import type { MachineVisual } from "../domain/simulation";
import { PLATE } from "./kit";
import { buildMachine, type BuiltMachine } from "./models";

/** The frame of `MachineThumb`, so a picture and a live model line up exactly. */
export const FRAME = { x: -62, y: -98, width: 124, height: 148 };
/** Where the middle of the plate falls in that frame, and drawing units per model unit. */
const PLATE_CENTRE_Y = 14.5;
const UNITS = 47 / (PLATE * Math.SQRT1_2);
const ELEVATION = Math.asin(24.5 / 47);

/** A photographer's room: a big soft light above, strips at the sides and dark gaps for metal to reflect. */
function room() {
  const scene = new THREE.Scene();
  const wall = (color: string, power: number, w: number, h: number, x: number, y: number, z: number) => {
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    sheet.position.set(x, y, z);
    sheet.lookAt(0, 0, 0);
    scene.add(sheet);
  };
  scene.background = new THREE.Color("#5a6066");
  wall("#fff8ee", 9, 7, 5, 1, 8, 1);
  wall("#ffffff", 5, 2.2, 7, 8, 3, 3);
  wall("#dfeaff", 4, 2.4, 7, -3, 3, 8);
  wall("#cfe0ff", 2.6, 6, 3, -8, 4, -3);
  wall("#0c0e10", 1, 5, 8, 5, 1, 9);
  wall("#74787c", 0.8, 24, 24, 0, -6, 0);
  return scene;
}

/** The lamps every view shares, so pictures and live models match. */
export function light(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  const studio = room();
  scene.environment = generator.fromScene(studio, 0.02).texture;
  scene.environmentIntensity = 0.8;
  studio.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    node.material.dispose();
  });
  generator.dispose();
  const sun = new THREE.DirectionalLight("#fff1dc", 2.7);
  sun.position.set(...SUN);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3, near: 0.5, far: 18 });
  scene.add(sun);
  return sun;
}
export const EXPOSURE = 1.25;
export const SUN: [number, number, number] = [-1.5, 8, 5];

/**
 * Receives shadows and nothing else, so a machine stands on whatever is behind the
 * canvas. With `fade` they die away towards the edge of the plane.
 */
export function shadowFloor(size: number, opacity: number, fade = false) {
  const material = new THREE.ShadowMaterial({ opacity, color: "#05090d" });
  if (fade)
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "varying vec2 vAt;\nvoid main() {\n\tvAt = uv * 2. - 1.;");
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "varying vec2 vAt;\nvoid main() {")
        .replace("#include <tonemapping_fragment>", "gl_FragColor.a *= smoothstep(1., .62, length(vAt));\n#include <tonemapping_fragment>");
    };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
  floor.receiveShadow = true;
  return floor;
}

/** Draws one machine at a time in the catalog's isometric frame. */
export class Studio {
  readonly renderer: THREE.WebGLRenderer;
  readonly sun: THREE.DirectionalLight;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  protected current: BuiltMachine | null = null;

  constructor(width: number, pixelRatio = 1) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, (width * FRAME.height) / FRAME.width, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.sun = light(this.scene, this.renderer);
    const floor = shadowFloor(4.3, 0.45, true);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.002;
    this.scene.add(floor);
    this.camera = new THREE.OrthographicCamera(
      FRAME.x / UNITS,
      (FRAME.x + FRAME.width) / UNITS,
      (PLATE_CENTRE_Y - FRAME.y) / UNITS,
      (PLATE_CENTRE_Y - FRAME.y - FRAME.height) / UNITS,
      0.1,
      40,
    );
    const flat = Math.cos(ELEVATION) * 15;
    this.camera.position.set(flat * Math.SQRT1_2, Math.sin(ELEVATION) * 15, flat * Math.SQRT1_2);
    this.camera.lookAt(0, 0, 0);
  }

  show(visual: MachineVisual) {
    this.clear();
    this.current = buildMachine(visual);
    this.scene.add(this.current.object);
  }

  draw(seconds: number, turn = 0) {
    if (!this.current) return;
    this.current.pose(seconds);
    this.current.object.rotation.y = turn;
    this.renderer.render(this.scene, this.camera);
  }

  clear() {
    if (!this.current) return;
    this.scene.remove(this.current.object);
    disposeMachine(this.current);
    this.current = null;
  }
}

/** Frees the shapes and the puffs' own materials; the other materials are shared by all machines. */
export function disposeMachine(machine: BuiltMachine) {
  machine.object.traverse((node) => {
    if (node instanceof THREE.Mesh) node.geometry.dispose();
    if (node instanceof THREE.Sprite) node.material.dispose();
  });
}
