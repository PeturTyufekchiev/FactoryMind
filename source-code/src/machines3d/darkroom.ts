import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import type { MachineVisual } from "../domain/simulation";
import { PLATE } from "./kit";
import { buildBelt, buildMachine, type BuiltMachine } from "./models";
import { FRAME, shadowFloor, Studio, SUN } from "./studio";

/** Drawn this many times larger, then reduced when the picture is saved. */
const OVERSIZE = 2;
const PASSES = 28;

/**
 * Takes the pictures of scripts/render-machines.mjs. Each one averages many
 * renders with the lamp moved a little, plus a faint lamp from every part of the
 * sky: shadows get soft edges and corners go dark, as in a photograph. Too slow
 * for the running app, which is why it is not part of it.
 */
export class Darkroom extends Studio {
  private shot: THREE.WebGLRenderTarget;
  private sum: THREE.WebGLRenderTarget;
  protected sky = new THREE.DirectionalLight("#dfe9f5", 2.1);
  private add = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { shot: { value: null } },
      vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform sampler2D shot; varying vec2 at; void main() { gl_FragColor = texture2D(shot, at) / ${PASSES}.; }`,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
    }),
  );
  private develop = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { sum: { value: null } },
      vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform sampler2D sum; varying vec2 at;
        void main() {
          vec4 light = texture2D(sum, at);
          gl_FragColor = vec4(light.rgb / max(light.a, 0.001), light.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb *= gl_FragColor.a;
        }`,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    }),
  );

  constructor(width: number, tall = (width * FRAME.height) / FRAME.width) {
    super(width * OVERSIZE);
    const height = Math.round(tall * OVERSIZE);
    this.renderer.setSize(width * OVERSIZE, height, false);
    const size = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter };
    this.shot = new THREE.WebGLRenderTarget(width * OVERSIZE, height, { ...size, samples: 4 });
    this.sum = new THREE.WebGLRenderTarget(width * OVERSIZE, height, { ...size, type: THREE.FloatType, depthBuffer: false });
    this.scene.environmentIntensity = 0.55;
    this.sun.intensity = 2.5;
    this.sun.shadow.radius = 1;
    this.sky.castShadow = true;
    this.sky.shadow.mapSize.set(512, 512);
    this.sky.shadow.normalBias = 0.03;
    this.sky.shadow.bias = -0.0008;
    Object.assign(this.sky.shadow.camera, { left: -3.4, right: 3.4, top: 3.6, bottom: -3.6, near: 0.5, far: 20 });
    this.scene.add(this.sky);
  }

  override draw(seconds: number) {
    if (!this.current) return;
    this.current.pose(seconds);
    const { renderer } = this;
    renderer.setRenderTarget(this.sum);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.autoClear = true;
    for (let i = 0; i < PASSES; i++) {
      // Evenly spread points: a small disc for the lamp, a dome for the sky.
      const turn = i * 2.39996,
        disc = Math.sqrt((i + 0.5) / PASSES) * 0.75;
      this.sun.position.set(SUN[0] + Math.cos(turn) * disc, SUN[1], SUN[2] + Math.sin(turn) * disc);
      const up = Math.sqrt(1 - (i + 0.5) / PASSES),
        out = Math.sqrt(1 - up * up);
      this.sky.position.set(Math.cos(turn) * out * 9, up * 9 + 0.6, Math.sin(turn) * out * 9);
      renderer.setRenderTarget(this.shot);
      renderer.clear();
      renderer.render(this.scene, this.camera);
      renderer.setRenderTarget(this.sum);
      renderer.autoClear = false;
      (this.add.material as THREE.ShaderMaterial).uniforms.shot.value = this.shot.texture;
      this.add.render(renderer);
      renderer.autoClear = true;
    }
    renderer.setRenderTarget(null);
    (this.develop.material as THREE.ShaderMaterial).uniforms.sum.value = this.sum.texture;
    this.develop.render(renderer);
  }
}

const LINE: MachineVisual[] = ["blowmolder", "filler", "capper", "inspection", "palletizer"];
const GAP = 1.1;
/** Belts that lead in and out, long enough to leave the picture. */
const LEAD = 6;

/** The sign-in page's picture: a bottling line at work that climbs to the right. */
export class LineRoom extends Darkroom {
  constructor(width: number, height: number) {
    super(width, height);
    const across = 15.4,
      up = (across * height) / width / 2;
    // The machines stand on the floor, so the middle of the picture is a little above it.
    Object.assign(this.camera, { left: -across / 2, right: across / 2, top: up + 1, bottom: 1 - up });
    this.camera.updateProjectionMatrix();

    const reach = 15;
    this.scene.remove(...this.scene.children.filter((node) => node instanceof THREE.Mesh));
    const floor = shadowFloor(reach * 2.6, 0.5);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    for (const [lamp, detail] of [[this.sun, 4096], [this.sky, 2048]] as const) {
      Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: -reach, far: 40 });
      lamp.shadow.camera.updateProjectionMatrix();
      lamp.shadow.mapSize.set(detail, detail);
    }

    const object = new THREE.Group(),
      parts: BuiltMachine[] = [],
      step = PLATE + GAP,
      end = ((LINE.length - 1) * step + PLATE + LEAD) / 2;
    const put = (built: BuiltMachine, x: number) => {
      built.object.position.x = x;
      object.add(built.object);
      parts.push(built);
    };
    LINE.forEach((kind, i) => {
      const x = (i - (LINE.length - 1) / 2) * step;
      put(buildMachine(kind), x);
      if (i) put(buildBelt(GAP, true), x - step / 2);
    });
    put(buildBelt(LEAD, true), -end);
    put(buildBelt(LEAD, true), end);
    object.rotation.y = Math.PI / 2;
    this.scene.add(object);
    // The first picture is also the still one, so it is taken when every belt carries something.
    this.current = { object, pose: (seconds) => parts.forEach((part) => part.pose(seconds + 1.2)) };
  }
}
