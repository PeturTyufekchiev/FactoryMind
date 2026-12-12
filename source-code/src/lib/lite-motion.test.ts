import { describe, expect, it } from "vitest";
import {
  detectSoftwareRendering,
  resolveLiteMotion,
  weakHardware,
} from "./lite-motion";

function canvasWith(renderer: string | null) {
  return {
    getContext: () =>
      renderer === null
        ? null
        : {
            RENDERER: 1,
            getExtension: (name: string) =>
              name === "WEBGL_debug_renderer_info"
                ? { UNMASKED_RENDERER_WEBGL: 2 }
                : null,
            getParameter: () => renderer,
          },
  } as unknown as HTMLCanvasElement;
}

describe("light motion", () => {
  it("recognizes software renderers and a refused WebGL context", () => {
    expect(detectSoftwareRendering(canvasWith("Google SwiftShader"))).toBe(true);
    expect(detectSoftwareRendering(canvasWith("llvmpipe (LLVM 15)"))).toBe(true);
    expect(detectSoftwareRendering(canvasWith(null))).toBe(true);
    expect(detectSoftwareRendering(canvasWith("Apple M2"))).toBe(false);
  });

  it("follows detection unless the user chose", () => {
    expect(resolveLiteMotion("auto", true)).toBe(true);
    expect(resolveLiteMotion("auto", false)).toBe(false);
    expect(resolveLiteMotion("off", true)).toBe(false);
    expect(resolveLiteMotion("on", false)).toBe(true);
  });
});

describe("weak hardware", () => {
  it("counts few cores or little memory, not an ordinary computer", () => {
    expect(weakHardware({ hardwareConcurrency: 4 })).toBe(true);
    expect(weakHardware({ hardwareConcurrency: 8, deviceMemory: 4 })).toBe(true);
    expect(weakHardware({ hardwareConcurrency: 8, deviceMemory: 8 })).toBe(false);
    expect(weakHardware({})).toBe(false);
  });
});
