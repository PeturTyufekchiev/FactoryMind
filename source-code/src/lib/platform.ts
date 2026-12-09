import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./auth";

export type ApprovalStatus = "pending" | "approved" | "rejected";

/** A company the signed-in user created that is not approved yet. */
export interface CompanyApplication {
  workspaceId: string;
  name: string;
  status: Exclude<ApprovalStatus, "approved">;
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
 */
export function usePlatformOwner(user: User | null) {
  const [owner, setOwner] = useState<boolean | null>(null);
  useEffect(() => {
    if (!supabase || !user) {
      setOwner(false);
      return;
    }
    let current = true;
    setOwner(null);
    void supabase
      .rpc("am_platform_owner")
      .then(({ data, error }) => current && setOwner(!error && data === true));
    return () => {
      current = false;
    };
  }, [user?.id]);
  return owner;
}
