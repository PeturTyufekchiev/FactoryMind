import { useCallback, useEffect, useState } from "react";
import {
  baselineReminderDue,
  freshReminder,
  reminderAfterRun,
  reminderPutOff,
  type ReminderMemory,
} from "../domain/company-baseline";
import type { FactoryProfile } from "../domain/factories";
import type { SimConfig } from "../domain/simulation";
import { supabase } from "./auth";
import { plainMessage } from "./server-messages";
import type { Business } from "./businesses";

export type BaselineSource = "lab" | "settings" | "proposal";

export interface BaselineChange {
  id: string;
  baseline: SimConfig;
  previous: SimConfig;
  source: BaselineSource;
  changedBy: string;
  createdAt: string;
}

export interface BaselineProposal {
  id: string;
  original: SimConfig;
  proposed: SimConfig;
  note: string;
  author: string;
  createdAt: string;
}

/** What the signed-in editor sent, and what became of it. */
export interface MyBaselineProposal {
  id: string;
  status: "pending" | "approved" | "declined";
  original: SimConfig;
  proposed: SimConfig;
  createdAt: string;
}

/** What the app passes to the pages for the active company's baseline. */
export interface CompanyBaseline {
  workspaceId: string;
  /** Administrators save; editors send proposals; operators only read. */
  canSave: boolean;
  canPropose: boolean;
  /** Whether the company has ever set its baseline on purpose. */
  isSet: boolean;
  history: BaselineChange[];
  proposals: BaselineProposal[];
  mine: MyBaselineProposal[];
  /** The history or the proposals did not load, so an empty list proves nothing. */
  failed: boolean;
  save: (next: SimConfig, source: "lab" | "settings") => Promise<void>;
  propose: (next: SimConfig, note: string) => Promise<void>;
  review: (proposalId: string, approve: boolean) => Promise<void>;
  /** Colleagues propose and save while the app is open. */
  refresh: () => Promise<void>;
}

interface Companies {
  save: (b: Business, profile: FactoryProfile) => Promise<void>;
  sync: () => Promise<void>;
}

type Row = Record<string, unknown>;

const localKey = (workspaceId: string) =>
  `factorymind.companyBaseline.set.${workspaceId}`;

/**
 * The active company's baseline: its change history, editors' proposals and
 * the actions the signed-in member may take. Cloud companies go through
 * dedicated database functions that only accept changed numbers; a local
 * company (no cloud account) saves its profile directly.
 */
export function useCompanyBaseline(
  business: Business | undefined,
  companies: Companies,
): CompanyBaseline | null {
  const [history, setHistory] = useState<BaselineChange[]>([]);
  const [proposals, setProposals] = useState<BaselineProposal[]>([]);
  const [mine, setMine] = useState<MyBaselineProposal[]>([]);
  const [localSet, setLocalSet] = useState(false);
  const [failed, setFailed] = useState(false);
  const cloud = business?.storage === "cloud" && !!supabase;
  const workspaceId = business?.id ?? null;
  const role = business?.role ?? null;

  const load = useCallback(async () => {
    if (!workspaceId) return;
    if (!cloud || !supabase) {
      setLocalSet(localStorage.getItem(localKey(workspaceId)) === "1");
      return;
    }
    const changes = await supabase.rpc("list_company_baseline_history", {
      p_workspace: workspaceId,
    });
    setFailed(!!changes.error);
    if (!changes.error)
      setHistory(
        ((changes.data ?? []) as Row[]).map((row) => ({
          id: String(row.id),
          baseline: row.baseline as SimConfig,
          previous: row.previous as SimConfig,
          source: row.source as BaselineSource,
          changedBy: String(row.changed_by_name ?? ""),
          createdAt: String(row.created_at),
        })),
      );
    if (role === "editor") {
      // A refusal here is a database from before 202612250004: the list is just not shown.
      const { data } = await supabase
        .from("company_baseline_proposals")
        .select("id,status,original,proposed,created_at")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(10);
      if (Array.isArray(data))
        setMine(data.map(({ created_at, ...row }) => ({ ...row, createdAt: created_at })) as MyBaselineProposal[]);
    }
    if (role !== "administrator") {
      setProposals([]);
      return;
    }
    const pending = await supabase.rpc("list_company_baseline_proposals", {
      p_workspace: workspaceId,
    });
    if (pending.error) setFailed(true);
    else
      setProposals(
        ((pending.data ?? []) as Row[]).map((row) => ({
          id: String(row.id),
          original: row.original as SimConfig,
          proposed: row.proposed as SimConfig,
          note: String(row.note ?? ""),
          author: String(row.author_name ?? ""),
          createdAt: String(row.created_at),
        })),
      );
  }, [workspaceId, cloud, role]);

  useEffect(() => {
    setHistory([]);
    setProposals([]);
    setMine([]);
    void load();
  }, [load]);

  if (!business) return null;
  const b = business;

  /** After a conflict the newer numbers are brought in, so the next press works. */
  async function refused(error: { code?: string; message: string }) {
    if (error.code === "40001") await companies.sync();
    return Error(plainMessage(error.message));
  }
  async function save(next: SimConfig, source: "lab" | "settings") {
    if (b.role !== "administrator")
      throw Error("Само администратор на фирмата може да променя базата.");
    if (cloud && supabase) {
      const { error } = await supabase.rpc("set_company_baseline", {
        p_workspace: b.id,
        p_baseline: next,
        p_revision: b.revision,
        p_source: source,
      });
      if (error) throw await refused(error);
      await companies.sync();
    } else {
      await companies.save(b, { ...b.profile, baseline: next });
      localStorage.setItem(localKey(b.id), "1");
    }
    await load();
  }

  async function propose(next: SimConfig, note: string) {
    if (!cloud || !supabase)
      throw Error("Предложенията работят само за фирми в облака.");
    const { error } = await supabase.rpc("submit_company_baseline", {
      p_workspace: b.id,
      p_baseline: next,
      p_revision: b.revision,
      p_note: note.trim(),
    });
    if (error) throw await refused(error);
    await load();
  }

  async function review(proposalId: string, approve: boolean) {
    if (!cloud || !supabase) return;
    const { error } = await supabase.rpc("review_company_baseline", {
      p_workspace: b.id,
      p_proposal: proposalId,
      p_approve: approve,
    });
    if (error) throw await refused(error);
    if (approve) await companies.sync();
    await load();
  }

  return {
    workspaceId: b.id,
    canSave: b.role === "administrator",
    canPropose: b.role === "editor" && cloud,
    // Not loaded is not "never set": nobody is asked to set it again because of a lost connection.
    isSet: cloud ? failed || history.length > 0 : localSet,
    history,
    proposals,
    mine,
    failed,
    save,
    propose,
    review,
    refresh: load,
  };
}

const reminderKey = (workspaceId: string) =>
  `factorymind.companyBaseline.reminder.v2.${workspaceId}`;

function readReminder(workspaceId: string): ReminderMemory {
  try {
    const raw = JSON.parse(
      localStorage.getItem(reminderKey(workspaceId)) ?? "{}",
    ) as Partial<ReminderMemory>;
    const n = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v) ? v : 0;
    return {
      runs: n(raw.runs),
      pauses: n(raw.pauses),
      hiddenUntil: n(raw.hiddenUntil),
    };
  } catch {
    return freshReminder;
  }
}

function writeReminder(workspaceId: string, memory: ReminderMemory) {
  try {
    localStorage.setItem(reminderKey(workspaceId), JSON.stringify(memory));
  } catch {
    /* Without storage the reminder simply starts over next visit. */
  }
}

/** Counts finished runs in this browser and tells when to remind. */
export function useBaselineReminder(company: CompanyBaseline | null) {
  const workspaceId = company?.canSave ? company.workspaceId : null;
  const [memory, setMemory] = useState(freshReminder);
  useEffect(() => {
    setMemory(workspaceId ? readReminder(workspaceId) : freshReminder);
  }, [workspaceId]);
  const noteRun = useCallback(() => {
    if (!workspaceId) return;
    const next = reminderAfterRun(readReminder(workspaceId), Date.now());
    writeReminder(workspaceId, next);
    setMemory(next);
  }, [workspaceId]);
  const putOff = useCallback(() => {
    if (!workspaceId) return;
    const next = reminderPutOff(readReminder(workspaceId), Date.now());
    writeReminder(workspaceId, next);
    setMemory(next);
  }, [workspaceId]);
  return {
    due:
      !!workspaceId &&
      baselineReminderDue(memory, company?.isSet ?? true, Date.now()),
    noteRun,
    putOff,
  };
}
