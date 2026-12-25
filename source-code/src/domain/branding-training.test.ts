import { describe, it, expect } from "vitest";
import { defaultLogo, validLogo, logoPresets } from "./branding";
import { trainingLessons } from "./training";
import { canViewPage } from "../lib/auth";
describe("shared business identity", () => {
  it("provides six valid friendly defaults and distinct factory presets", () => {
    for (const value of logoPresets)
      expect(validLogo({ kind: "preset", value })).toBe(true);
    expect(defaultLogo("heavy-clay")).not.toEqual(defaultLogo("lumos-led"));
  });
  it("rejects external URLs, executable formats, unknown presets and oversized payloads", () => {
    for (const logo of [
      null,
      { kind: "preset", value: "unknown" },
      { kind: "upload", value: "https://example.com/logo.png" },
      { kind: "upload", value: "data:image/svg+xml;base64,PHN2Zz4=" },
      {
        kind: "upload",
        value: "data:image/png;base64,iVBORw0KGgo" + "A".repeat(200000),
      },
    ])
      expect(validLogo(logo)).toBe(false);
  });
});
describe("role aware workspace and learning", () => {
  it("hides financial and import pages from company operators and editors", () => {
    for (const role of ["operator", "editor"] as const) {
      expect(canViewPage(role, "finance")).toBe(false);
      expect(canViewPage(role, "data")).toBe(true);
      expect(canViewPage(role, "analytics")).toBe(true);
    }
    expect(canViewPage("administrator", "finance")).toBe(true);
    expect(canViewPage("administrator", "data")).toBe(true);
  });
  it("offers only permitted lessons and includes a complete analysis to simulation workflow", () => {
    for (const role of ["operator", "editor", "administrator"] as const) {
      const lessons = trainingLessons(role);
      expect(lessons.map((l) => l.id)).toEqual(
        expect.arrayContaining([
          "workspace",
          "overview",
          "analytics",
          "diagnostics",
          "simulator",
          "scenarios",
          "methodology",
        ]),
      );
      for (const lesson of lessons)
        expect(canViewPage(role, lesson.page)).toBe(true);
      expect(lessons.map((l) => l.id)).toContain("shifts");
      // The lessons of a chapter stand together, or its heading would come twice.
      const chapters = lessons.map((l) => l.chapter);
      expect(chapters.filter((c, i) => c !== chapters[i - 1])).toEqual([...new Set(chapters)]);
    }
    expect(trainingLessons("operator").some((l) => l.id === "layout")).toBe(
      false,
    );
    expect(trainingLessons("editor").some((l) => l.id === "branding")).toBe(
      true,
    );
    expect(trainingLessons("editor").some((l) => l.id === "finance")).toBe(
      false,
    );
  });
});
