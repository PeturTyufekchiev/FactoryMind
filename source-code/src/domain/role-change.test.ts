import { describe, expect, it } from "vitest";
import { roleAbilities, roleChange } from "./roles";

describe("role change notice", () => {
  it("a promotion lists only the new abilities", () => {
    const change = roleChange("operator", "editor");
    expect(change.promoted).toBe(true);
    expect(change.lost).toEqual([]);
    expect(change.gained.length).toBe(
      roleAbilities("editor").length - roleAbilities("operator").length,
    );
  });
  it("a demotion lists what was taken away", () => {
    const change = roleChange("administrator", "operator");
    expect(change.promoted).toBe(false);
    expect(change.gained).toEqual([]);
    expect(change.lost).toContain("Управление на екипа, поканите и ролите");
  });
});
