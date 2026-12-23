import { deviceStore } from "./consent";
/**
 * Light motion: when the browser draws without the graphics card (hardware
 * acceleration off, or a software renderer), full-screen masks, backdrop blur
 * and many simultaneous animations stutter. In that case the app switches to a
 * lighter set of effects. The user can override the choice per browser.
 */
const STORAGE_KEY = "factorymind.lite-motion.v1";
const CLASS_NAME = "lite-motion";

export type LiteMotionChoice = "auto" | "on" | "off";

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;

/** True when no graphics card is used to draw the page. */
export function detectSoftwareRendering(
  canvas: Pick<HTMLCanvasElement, "getContext"> = document.createElement("canvas"),
): boolean {
  try {
    const gl = (canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true }) ??
      canvas.getContext("experimental-webgl", {
        failIfMajorPerformanceCaveat: true,
      })) as WebGLRenderingContext | null;
    // Browsers refuse such a context exactly when drawing would be slow.
    if (!gl) return true;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info
      ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return SOFTWARE_RENDERER.test(renderer);
  } catch {
    return false;
  }
}

export function readLiteMotionChoice(): LiteMotionChoice {
  try {
    const value = deviceStore.getItem(STORAGE_KEY);
    return value === "on" || value === "off" ? value : "auto";
  } catch {
    return "auto";
  }
}

export function writeLiteMotionChoice(choice: LiteMotionChoice) {
  try {
    if (choice === "auto") deviceStore.removeItem(STORAGE_KEY);
    else deviceStore.setItem(STORAGE_KEY, choice);
  } catch {
    /* Private mode: the choice lasts for this page only. */
  }
  applyLiteMotion(choice);
}

let detected: boolean | null = null;
/** Software rendering, detected once per page load. */
export function softwareRendering() {
  detected ??= detectSoftwareRendering();
  return detected;
}

export function resolveLiteMotion(choice: LiteMotionChoice, software: boolean) {
  return choice === "on" || (choice === "auto" && software);
}

/**
 * A modest computer with a working graphics card: animations stay, only the
 * costly blur behind panels goes and the simulator redraws less often.
 */
export function weakHardware(
  info: { hardwareConcurrency?: number; deviceMemory?: number } = navigator,
) {
  return (
    (info.hardwareConcurrency ?? 8) <= 4 || (info.deviceMemory ?? 8) <= 4
  );
}

export const lowPowerActive = () =>
  document.documentElement.classList.contains("low-power");

/** Sets or clears the root class that the light-motion styles key on. */
export function applyLiteMotion(choice = readLiteMotionChoice()) {
  const lite = resolveLiteMotion(choice, choice === "auto" && softwareRendering());
  document.documentElement.classList.toggle(CLASS_NAME, lite);
  document.documentElement.classList.toggle(
    "low-power",
    choice === "auto" && !lite && weakHardware(),
  );
  return lite;
}

export function liteMotionActive() {
  return document.documentElement.classList.contains(CLASS_NAME);
}
