import { describe, expect, it, vi } from "vitest";

vi.mock("./auth", () => ({ supabase: null }));

import {
  belongsToLibrary,
  canDeleteScenario,
  type LibraryScenario,
} from "./scenario-library";
import { defaultConfig } from "../domain/simulation";

const me = "user-me";
const colleague = "user-colleague";
const workspace = "ws-1";

function scenario(overrides: Partial<LibraryScenario>): LibraryScenario {
  return {
    id: "s1",
    name: "Тест",
    configuration: { ...defaultConfig, factoryId: "lumos" },
    ownerId: me,
    shared: false,
    workspaceId: workspace,
    createdAt: "2026-12-09T10:00:00Z",
    ...overrides,
  };
}

describe("scenario library visibility", () => {
  it("shows my scenarios of this workspace and hides those of another", () => {
    expect(belongsToLibrary(scenario({}), "lumos", workspace, me)).toBe(true);
    expect(
      belongsToLibrary(scenario({ workspaceId: "ws-2" }), "lumos", workspace, me),
    ).toBe(false);
  });

  it("matches older personal scenarios without a workspace by factory", () => {
    const legacy = scenario({ workspaceId: null });
    expect(belongsToLibrary(legacy, "lumos", workspace, me)).toBe(true);
    expect(belongsToLibrary(legacy, "verde-pack", workspace, me)).toBe(false);
    const unlabelled = scenario({
      workspaceId: null,
      configuration: { ...defaultConfig, factoryId: undefined },
    });
    expect(belongsToLibrary(unlabelled, "heavy-clay", null, me)).toBe(true);
  });

  it("shows a colleague's scenario only when shared in this workspace", () => {
    const theirs = scenario({ ownerId: colleague });
    expect(belongsToLibrary(theirs, "lumos", workspace, me)).toBe(false);
    expect(
      belongsToLibrary({ ...theirs, shared: true }, "lumos", workspace, me),
    ).toBe(true);
    expect(
      belongsToLibrary({ ...theirs, shared: true }, "lumos", null, me),
    ).toBe(false);
  });
});

describe("scenario deletion rights", () => {
  const shared = scenario({ ownerId: colleague, shared: true });

  it("lets the author delete", () => {
    expect(canDeleteScenario(scenario({}), me, null)).toBe(true);
  });

  it("lets a workspace administrator delete a shared scenario", () => {
    expect(canDeleteScenario(shared, me, { id: workspace, isAdmin: true })).toBe(
      true,
    );
  });

  it("refuses other members and administrators of another workspace", () => {
    expect(canDeleteScenario(shared, me, { id: workspace, isAdmin: false })).toBe(
      false,
    );
    expect(canDeleteScenario(shared, me, { id: "ws-2", isAdmin: true })).toBe(
      false,
    );
  });
});
