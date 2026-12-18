import { afterEach, describe, expect, it, vi } from "vitest";
import type { MouseEvent } from "react";
import { celebrate, expandInto, pulseConfirm, revealFrom } from "./motion";

function stubMotion(reduced: boolean, lite = false) {
  const append = vi.fn();
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: reduced }),
  });
  vi.stubGlobal("document", {
    documentElement: { classList: { contains: () => lite } },
    body: { append },
    createElement: () => ({}),
  });
  return append;
}

afterEach(() => vi.unstubAllGlobals());

describe("motion helpers under reduced or light motion", () => {
  it.each([
    ["reduced motion", true, false],
    ["light motion", false, true],
  ])("%s applies the change at once and adds nothing", (_, reduced, lite) => {
    const append = stubMotion(reduced, lite);
    const update = vi.fn();
    revealFrom({} as MouseEvent<HTMLElement>, update);
    expandInto("machine-focus", update, {} as HTMLElement);
    expect(update).toHaveBeenCalledTimes(2);
    celebrate();
    pulseConfirm();
    expect(append).not.toHaveBeenCalled();
  });
});
