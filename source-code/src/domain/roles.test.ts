import { describe, it, expect } from "vitest";
import { can, roleLabels, type Role } from "../lib/auth";
describe("factory role capabilities", () => {
  it("allows editors to design a line and save personal scenarios", () => {
    for (const action of ["read", "save", "layout"] as const)
      expect(can("editor", action)).toBe(true);
    expect(roleLabels.editor).toBe("Редактор");
  });
  it("keeps imports, finance, business configuration and users administrative", () => {
    for (const action of ["import", "finance", "configure", "users"] as const) {
      expect(can("editor", action)).toBe(false);
      expect(can("operator", action)).toBe(false);
      expect(can("administrator", action)).toBe(true);
    }
  });
  it("keeps operator layouts read-only and anonymous access unavailable", () => {
    expect(can("operator", "layout")).toBe(false);
    for (const role of ["operator", "editor", "administrator"] as Role[])
      expect(can(role, "read")).toBe(true);
    expect(can(null, "layout")).toBe(false);
  });
});
