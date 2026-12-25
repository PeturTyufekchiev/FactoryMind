import type { SimConfig } from "../domain/simulation";
import { supabase } from "./auth";

/** A scenario saved in Supabase, as the library shows it. */
export interface LibraryScenario {
  id: string;
  name: string;
  configuration: SimConfig;
  ownerId: string;
  shared: boolean;
  workspaceId: string | null;
  createdAt: string;
}

/** The cloud workspace whose team can see shared scenarios. */
export interface ScenarioWorkspace {
  id: string;
  isAdmin: boolean;
}

interface ScenarioRow {
  id: string;
  name: string;
  configuration: SimConfig;
  owner_id: string;
  shared: boolean;
  workspace_id: string | null;
  created_at: string;
}

/**
 * Whether a scenario the database returned belongs in this factory's library:
 * the user's own scenarios for this workspace or factory, and team scenarios
 * shared in this workspace.
 */
export function belongsToLibrary(
  scenario: LibraryScenario,
  factoryId: string,
  workspaceId: string | null,
  userId: string,
) {
  if (scenario.ownerId !== userId)
    return scenario.shared && !!workspaceId && scenario.workspaceId === workspaceId;
  if (scenario.workspaceId) return scenario.workspaceId === workspaceId;
  const scenarioFactory = scenario.configuration?.factoryId;
  return (
    scenarioFactory === factoryId ||
    (factoryId === "heavy-clay" && !scenarioFactory)
  );
}

/** Mirrors the database rule: the author, or an administrator of the team it is shared with. */
export function canDeleteScenario(
  scenario: LibraryScenario,
  userId: string,
  workspace: ScenarioWorkspace | null,
) {
  return (
    scenario.ownerId === userId ||
    (scenario.shared &&
      !!workspace?.isAdmin &&
      scenario.workspaceId === workspace.id)
  );
}

function client() {
  if (!supabase) throw Error("Supabase не е конфигуриран.");
  return supabase;
}

export async function currentUserId() {
  const { data, error } = await client().auth.getUser();
  if (error || !data.user)
    throw Error("Няма активна сесия. Влезте отново.");
  return data.user.id;
}

export async function fetchScenarioLibrary(): Promise<LibraryScenario[]> {
  const { data, error } = await client()
    .from("simulation_scenarios")
    .select("id,name,configuration,owner_id,shared,workspace_id,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw Error(error.message);
  return ((data ?? []) as ScenarioRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    configuration: row.configuration,
    ownerId: row.owner_id,
    shared: row.shared,
    workspaceId: row.workspace_id,
    createdAt: row.created_at,
  }));
}

/** Names of the workspace members, for the "shared by" line. `list_business_members` answers only administrators. */
export async function fetchAuthorNames(workspaceId: string) {
  const { data, error } = await client().rpc("maintenance_team", {
    p_workspace: workspaceId,
  });
  if (error) return new Map<string, string>();
  return new Map(
    ((data ?? []) as { user_id: string; display_name: string | null }[]).map(
      (member) => [member.user_id, member.display_name ?? ""],
    ),
  );
}

export async function setScenarioShared(
  id: string,
  shared: boolean,
  workspaceId: string,
) {
  const { data, error } = await client()
    .from("simulation_scenarios")
    .update({ shared, workspace_id: workspaceId })
    .eq("id", id)
    .select("id");
  if (error) throw Error(error.message);
  if (!data?.length) throw Error("Само авторът може да променя споделянето.");
}

export async function deleteScenario(id: string) {
  const { data, error } = await client()
    .from("simulation_scenarios")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw Error(error.message);
  if (!data?.length)
    throw Error("Само авторът или администратор може да изтрие сценария.");
}
