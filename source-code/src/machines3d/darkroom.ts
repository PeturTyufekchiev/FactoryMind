import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { FRAME, Studio, SUN } from "./studio";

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
  private sky = new THREE.DirectionalLight("#dfe9f5", 2.1);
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

  constructor(width: number) {
    super(width * OVERSIZE);
    const height = Math.round((width * OVERSIZE * FRAME.height) / FRAME.width);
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
