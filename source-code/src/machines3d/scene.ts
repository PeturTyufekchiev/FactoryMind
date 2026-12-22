import * as THREE from "three";
import type { MachineVisual } from "../domain/simulation";
import { mat, PLATE } from "./kit";
import { buildBelt, buildMachine, type BuiltMachine } from "./models";
import { disposeMachine, EXPOSURE, light, shadowFloor, SUN } from "./studio";

/** Side of a machine's plate on the factory floor, in the floor's pixels. */
const PLATE_PX = 116;
/** Must match `perspective` of .scene3d-viewport. */
const PERSPECTIVE = 1200;

export interface SceneMachine {
  id: string;
  visual: MachineVisual;
  x: number;
  y: number;
  /** Colour of the state lamp. */
  color: string;
  running: boolean;
  selected: boolean;
}
/** A conveyor from one machine to the next, given by the machines' centres. */
export interface SceneBelt {
  from: { x: number; y: number };
  to: { x: number; y: number };
  loaded: boolean;
  running: boolean;
}
export interface SceneView {
  machines: SceneMachine[];
  belts: SceneBelt[];
  width: number;
  height: number;
  pan: { x: number; y: number };
  scale: number;
  tilt: number;
  rotation: number;
}
interface Placed {
  key: string;
  built: BuiltMachine;
  /** Only machines have a state lamp and a frame for the selected one. */
  lamp?: THREE.MeshBasicMaterial;
  frame?: THREE.Mesh;
  seconds: number;
  running: boolean;
}

/** Draws the machine models exactly over the floor that CSS transforms lay out. */
export class FactoryStage {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 20, 40000);
  private world = new THREE.Group();
  private sun: THREE.DirectionalLight;
  private placed = new Map<string, Placed>();
  private frameShape = new THREE.BoxGeometry(PLATE + 0.22, 0.06, PLATE + 0.22);
  private lampShape = new THREE.CylinderGeometry(0.1, 0.12, 0.16, 20);
  private frameColor = new THREE.MeshBasicMaterial({ color: "#22d3ee", toneMapped: false });
  /** Catches shadows; the visible floor is the CSS one under the canvas. */
  private floor = shadowFloor(1, 0.42);
  private height = 1;

  /** `rich` adds shadows and surface relief, which only a graphics card draws quickly. */
  constructor(rich: boolean) {
    if (!rich)
      for (const m of Object.values(mat))
        if (m instanceof THREE.MeshStandardMaterial) m.normalMap = m.roughnessMap = null;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.enabled = rich;
    this.sun = light(this.scene, this.renderer);
    this.world.matrixAutoUpdate = false;
    // The light travels with the floor, so shadows do not slide while the camera turns.
    this.world.add(this.sun, this.sun.target, this.floor);
    this.scene.add(this.world);
  }

  resize(width: number, height: number) {
    if (!width || !height) return;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / 2 / PERSPECTIVE));
    this.camera.aspect = width / height;
    this.camera.position.z = PERSPECTIVE;
    this.camera.updateProjectionMatrix();
  }

  update(view: SceneView) {
    const unit = PLATE_PX / PLATE;
    const seen = new Set<string>();
    for (const machine of view.machines) {
      const key = `${machine.id}/${machine.visual}`;
      seen.add(key);
      let item = this.placed.get(key);
      if (!item) {
        const built = buildMachine(machine.visual);
        const lamp = new THREE.MeshBasicMaterial({ toneMapped: false });
        const bulb = new THREE.Mesh(this.lampShape, lamp);
        bulb.position.set(PLATE / 2 - 0.16, 0.16, PLATE / 2 - 0.16);
        const frame = new THREE.Mesh(this.frameShape, this.frameColor);
        frame.position.y = 0.03;
        built.object.add(bulb, frame);
        item = this.place({ key, built, lamp, frame, seconds: 0, running: false });
      }
      item.built.object.position.set(machine.x - view.width / 2, view.height / 2 - machine.y, 0);
      item.lamp?.color.set(machine.color);
      item.frame!.visible = machine.selected;
      item.running = machine.running;
    }
    for (const [i, { from, to, loaded, running }] of view.belts.entries()) {
      const dx = to.x - from.x,
        dy = to.y - from.y,
        away = Math.hypot(dx, dy);
      // From plate edge to plate edge.
      const plate = (PLATE_PX * away) / Math.max(Math.abs(dx), Math.abs(dy), 1);
      const length = Math.round(away - plate) / unit;
      if (length < 0.3) continue;
      const key = `belt ${i}/${length}/${loaded}`;
      seen.add(key);
      const item =
        this.placed.get(key) ?? this.place({ key, built: buildBelt(length, loaded), seconds: 0, running: false });
      item.built.object.position.set((from.x + to.x - view.width) / 2, (view.height - from.y - to.y) / 2, 0);
      item.built.object.rotation.y = -Math.atan2(dy, dx);
      item.running = running;
    }
    for (const [key, item] of this.placed) if (!seen.has(key)) this.drop(item);

    // The same chain as the CSS transform, with y pointing up. CSS scale() leaves z alone.
    const rad = THREE.MathUtils.degToRad;
    this.world.matrix
      .makeTranslation(view.pan.x, this.height * 0.02 - view.pan.y, 0)
      .multiply(new THREE.Matrix4().makeScale(view.scale, view.scale, 1))
      .multiply(new THREE.Matrix4().makeRotationX(-rad(view.tilt)))
      .multiply(new THREE.Matrix4().makeRotationZ(-rad(view.rotation)));
    this.world.matrixWorldNeedsUpdate = true;

    const reach = Math.max(view.width, view.height) / 2 + 160;
    const { shadow } = this.sun;
    this.sun.position.set(SUN[0], -SUN[2], SUN[1]).multiplyScalar(reach / SUN[1]);
    this.floor.scale.setScalar(reach * 2);
    shadow.radius = 3;
    if (shadow.camera.right !== reach) {
      Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 3 });
      shadow.camera.updateProjectionMatrix();
      shadow.normalBias = 0.6;
      shadow.mapSize.set(2048, 2048);
      shadow.map?.dispose();
      shadow.map = null;
    }
  }

  /** True while at least one machine is working and so needs new frames. */
  get moving() {
    return [...this.placed.values()].some((item) => item.running);
  }

  draw(elapsed = 0) {
    for (const item of this.placed.values())
      if (item.running) item.built.pose((item.seconds += elapsed));
    this.renderer.render(this.scene, this.camera);
  }

  private place(item: Placed) {
    // Models stand on y; the floor of the CSS scene is its xy plane.
    item.built.object.rotation.x = Math.PI / 2;
    item.built.object.scale.setScalar(PLATE_PX / PLATE);
    this.world.add(item.built.object);
    this.placed.set(item.key, item);
    return item;
  }

  private drop(item: Placed) {
    this.world.remove(item.built.object);
    disposeMachine(item.built);
    item.lamp?.dispose();
    this.placed.delete(item.key);
  }

  dispose() {
    for (const item of [...this.placed.values()]) this.drop(item);
    this.frameShape.dispose();
    this.lampShape.dispose();
    this.frameColor.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
