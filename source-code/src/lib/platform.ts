import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./auth";

export type ApprovalStatus = "pending" | "approved" | "rejected";

/** A company the signed-in user created that is not approved yet. */
export interface CompanyApplication {
  workspaceId: string;
  name: string;
  /** "suspended": it was in use and the platform stopped it, so its data is still there. */
  status: Exclude<ApprovalStatus, "approved"> | "suspended";
  note: string | null;
  submittedAt: string;
}

/** A company as the platform owner sees it in the console. */
export interface PlatformCompany {
  workspaceId: string;
  name: string;
  sector: string | null;
  product: string | null;
  description: string | null;
  status: ApprovalStatus;
  note: string | null;
  ownerEmail: string | null;
  ownerName: string | null;
  members: number;
  submittedAt: string;
  reviewedAt: string | null;
}

function client() {
  if (!supabase) throw Error("Supabase не е конфигуриран.");
  return supabase;
}

export async function fetchMyApplication(): Promise<CompanyApplication | null> {
  const { data, error } = await client().rpc("my_workspace_application");
  if (error) throw Error(error.message);
  const row = (data ?? [])[0] as
    | {
        workspace_id: string;
        name: string;
        status: CompanyApplication["status"];
        note: string | null;
        submitted_at: string;
      }
    | undefined;
  return row
    ? {
        workspaceId: row.workspace_id,
        name: row.name,
        status: row.status,
        note: row.note,
        submittedAt: row.submitted_at,
      }
    : null;
}

export async function fetchPlatformCompanies(): Promise<PlatformCompany[]> {
  const { data, error } = await client().rpc("platform_workspaces");
  if (error) throw Error(error.message);
  return (
    (data ?? []) as {
      workspace_id: string;
      name: string;
      sector: string | null;
      product: string | null;
      description: string | null;
      status: ApprovalStatus;
      note: string | null;
      owner_email: string | null;
      owner_name: string | null;
      members: number;
      submitted_at: string;
      reviewed_at: string | null;
    }[]
  ).map((row) => ({
    workspaceId: row.workspace_id,
    name: row.name,
    sector: row.sector,
    product: row.product,
    description: row.description,
    status: row.status,
    note: row.note,
    ownerEmail: row.owner_email,
    ownerName: row.owner_name,
    members: row.members,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
  }));
}

export async function reviewCompany(
  workspaceId: string,
  approve: boolean,
  note: string,
) {
  const { error } = await client().rpc("review_workspace", {
    p_workspace: workspaceId,
    p_approve: approve,
    p_note: note.trim() || null,
  });
  if (error) throw Error(error.message);
}

/**
 * Whether the signed-in account is a platform owner; null while checking.
 * Any failure (for example before the database change exists) means "no".
 * The server only counts an owner with two-step sign-in once the code is in,
 * so the answer is asked again for every new session object, as useAssurance
 * does; a known answer for the same person stays on screen meanwhile.
 */
export function usePlatformOwner(user: User | null) {
  const [state, setState] = useState<{ id: string | null; owner: boolean | null }>({
    id: null,
    owner: null,
  });
  useEffect(() => {
    if (!supabase || !user) return;
    let current = true;
    void supabase
      .rpc("am_platform_owner")
      .then(
        ({ data, error }) =>
          current && setState({ id: user.id, owner: !error && data === true }),
      );
    return () => {
      current = false;
    };
  }, [user]);
  if (!supabase || !user) return false;
  return state.id === user.id ? state.owner : null;
}

async function platformCall(name: string, args: Record<string, unknown>) {
  const { error } = await client().rpc(name, args);
  if (error) throw Error(error.message);
}

/** Reversible: the company stops working until it is restored. */
export const suspendCompany = (workspaceId: string, note: string) =>
  platformCall("platform_suspend_workspace", {
    p_workspace: workspaceId,
    p_note: note.trim() || null,
  });

export const restoreCompany = (workspaceId: string) =>
  platformCall("platform_restore_workspace", { p_workspace: workspaceId });

/** Permanent: the confirmation must be the company name, typed exactly. */
export const deleteCompany = (workspaceId: string, confirmation: string) =>
  platformCall("platform_delete_workspace", {
    p_workspace: workspaceId,
    p_confirmation: confirmation,
  });

export type PlatformActivityAction =
  | "business_created"
  | "business_resubmitted"
  | "business_approved"
  | "business_rejected"
  | "business_suspended"
  | "business_restored"
  | "business_deleted_by_platform";

export interface PlatformActivity {
  at: string;
  action: PlatformActivityAction;
  workspaceId: string | null;
  company: string | null;
  actor: string | null;
}

/** Decisions on companies, newest first, for the console timeline. */
export async function fetchPlatformActivity(limit = 60): Promise<PlatformActivity[]> {
  const { data, error } = await client().rpc("platform_activity", {
    p_limit: limit,
  });
  if (error) throw Error(error.message);
  return (
    (data ?? []) as {
      at: string;
      action: PlatformActivityAction;
      workspace_id: string | null;
      company: string | null;
      actor: string | null;
    }[]
  ).map((row) => ({
    at: row.at,
    action: row.action,
    workspaceId: row.workspace_id,
    company: row.company,
    actor: row.actor,
  }));
}
