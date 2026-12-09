import { describe, expect, it } from "vitest";
import { cleanEarned, mergeEarned } from "./achievements";

describe("achievements", () => {
  it("drops unknown badges and values that are not dates", () => {
    expect(
      cleanEarned({ "first-breakdown": "2026-12-01", hacker: "2026-12-01", passport: 5 }),
    ).toEqual({ "first-breakdown": "2026-12-01" });
    expect(cleanEarned(null)).toEqual({});
  });

  it("keeps the earliest date when two devices earned the same badge", () => {
    expect(
      mergeEarned(
        { passport: "2026-12-05", "first-simulation": "2026-12-01" },
        { passport: "2026-12-02" },
      ),
    ).toEqual({ passport: "2026-12-02", "first-simulation": "2026-12-01" });
  });
});
