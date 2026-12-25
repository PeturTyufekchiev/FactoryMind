import { describe, expect, it } from "vitest";
import { rebase } from "./draft";

describe("rebase", () => {
  const before = { name: "А", about: { goal: "", unit: "бр." }, machines: [1, 2] };
  it("keeps what was typed and takes in what was saved elsewhere", () => {
    expect(
      rebase(
        { ...before, name: "Б", about: { goal: "моя", unit: "бр." } },
        before,
        { name: "А", about: { unit: "кг", goal: "" }, machines: [2, 1] },
      ),
    ).toEqual({ name: "Б", about: { goal: "моя", unit: "кг" }, machines: [2, 1] });
  });
  it("lets the saved value win where both changed", () => {
    expect(rebase({ ...before, name: "Б" }, before, { ...before, name: "В" }).name).toBe("В");
  });
  it("is not fooled by another order of the keys", () => {
    expect(
      rebase({ ...before, about: { goal: "моя", unit: "бр." } }, before, {
        ...before,
        about: { unit: "бр.", goal: "" },
      }).about.goal,
    ).toBe("моя");
  });
});
