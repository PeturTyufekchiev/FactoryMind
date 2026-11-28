import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./auth";
import type {
  Asset,
  Incident,
  WorkOrder,
  Part,
  Reservation,
  Observation,
  Knowledge,
  MaintenanceNotice,
  Cost,
  Purchase,
  AssetData,
} from "../domain/maintenance";
export interface MaintenanceData {
  assets: Asset[];
  incidents: Incident[];
  jobs: WorkOrder[];
  parts: Part[];
  reservations: Reservation[];
  observations: Observation[];
  knowledge: Knowledge[];
  notices: MaintenanceNotice[];
  reads: { notification_id: string }[];
  costs: Cost[];
  prices: {
    part_id: string;
    unit_price: number;
    currency: string;
    quote_url?: string;
    quote_date?: string;
  }[];
  finance: { asset_id: string; data: AssetData }[];
  movements: {
    id: string;
    part_id: string;
    job_id: string | null;
    quantity: number;
    reason: string;
    created_at: string;
  }[];
  purchases: Purchase[];
  votes: { knowledge_id: string; user_id: string; helpful: boolean }[];
  members: { user_id: string; display_name: string; role: string }[];
  scheduler: boolean;
}
const empty: MaintenanceData = {
  assets: [],
  incidents: [],
  jobs: [],
  parts: [],
  reservations: [],
  observations: [],
  knowledge: [],
  notices: [],
  reads: [],
  costs: [],
  prices: [],
  finance: [],
  movements: [],
  purchases: [],
  votes: [],
  members: [],
  scheduler: false,
};
export function useMaintenance(workspace?: string, admin = false) {
  const [state, setState] = useState<{
    workspace?: string;
    data: MaintenanceData;
  }>({ data: empty });
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    setError("");
    if (!workspace || !supabase) {
      setState({ workspace, data: empty });
      return;
    }
    setLoading(true);
    const tables = [
      "asset_passports",
      "asset_incidents",
      "work_orders",
      "spare_parts",
      "part_reservations",
      "asset_observations",
      "maintenance_knowledge",
      "maintenance_notifications",
      "notification_reads",
      "maintenance_costs",
      "part_prices",
      "asset_finance",
      "stock_movements",
      "purchase_requests",
      "knowledge_votes",
    ] as const;
    const results = await Promise.all(
      tables.map(async (table) => {
        if (
          !admin &&
          ["maintenance_costs", "part_prices", "asset_finance"].includes(table)
        )
          return { data: [], error: null };
        const records: Record<string, any>[] = []; // Database rows are narrowed to domain types below.
        const keys: Record<string, string[]> = {
          knowledge_votes: ["knowledge_id", "user_id"],
          part_reservations: ["job_id", "part_id"],
          notification_reads: ["notification_id", "user_id"],
          maintenance_costs: ["job_id"],
          part_prices: ["part_id"],
          asset_finance: ["asset_id"],
        };
        for (let offset = 0; ; offset += 500) {
          let query = supabase!.from(table).select("*");
          if (
            [
              "asset_passports",
              "asset_incidents",
              "work_orders",
              "spare_parts",
              "maintenance_knowledge",
              "maintenance_notifications",
              "purchase_requests",
            ].includes(table)
          )
            query = query.eq("workspace_id", workspace);
          for (const key of keys[table] ?? ["id"]) query = query.order(key);
          const result = await query.range(offset, offset + 499);
          if (result.error) return result;
          records.push(...(result.data ?? []));
          if ((result.data?.length ?? 0) < 500)
            return { data: records, error: null };
          if (request !== generation.current) return { data: [], error: null };
        }
      }),
    );
    if (request !== generation.current) return;
    const failed = results.find((r) => r.error);
    if (failed) {
      setError(failed.error?.message ?? "Сервизните данни не се заредиха.");
      setState({ workspace, data: empty });
      setLoading(false);
      return;
    }
    const [
      assets,
      incidents,
      jobs,
      parts,
      reservations,
      observations,
      knowledge,
      notices,
      reads,
      costs,
      prices,
      finance,
      movements,
      purchases,
      votes,
    ] = results.map((r) => r.data ?? []);
    // Related tables are additionally filtered to the selected workspace after server RLS.
    const assetIds = new Set(assets.map((a) => a.id)),
      jobIds = new Set(jobs.map((j) => j.id)),
      partIds = new Set(parts.map((p) => p.id)),
      noticeIds = new Set(notices.map((n) => n.id));
    const [members, scheduler] = await Promise.all([
      supabase.rpc("maintenance_team", { p_workspace: workspace }),
      supabase.rpc("maintenance_scheduler_status"),
    ]);
    if (request !== generation.current) return;
    setState({
      workspace,
      data: {
        assets,
        incidents,
        jobs,
        parts,
        reservations: reservations.filter((r) => jobIds.has(r.job_id)),
        observations: observations.filter((o) => assetIds.has(o.asset_id)),
        knowledge,
        notices,
        reads: reads.filter((r) => noticeIds.has(r.notification_id)),
        costs: costs.filter((c) => jobIds.has(c.job_id)),
        prices: prices.filter((p) => partIds.has(p.part_id)),
        finance: finance.filter((f) => assetIds.has(f.asset_id)),
        movements: movements.filter((m) => partIds.has(m.part_id)),
        purchases,
        votes: votes.filter((v) =>
          knowledge.some((k) => k.id === v.knowledge_id),
        ),
        members: members.data ?? [],
        scheduler: scheduler.data === true,
      } as MaintenanceData,
    });
    setLoading(false);
  }, [workspace, admin]);
  useEffect(() => {
    setState({ workspace, data: empty });
    void reload();
    return () => {
      generation.current++;
    };
  }, [reload]);
  async function mutate(name: string, payload: Record<string, unknown>) {
    if (!supabase || !workspace) throw Error("Изберете облачна фабрика.");
    const { data, error } = await supabase.rpc(name, payload);
    if (error) throw Error(error.message);
    await reload();
    window.dispatchEvent(new Event("factorymind-notifications"));
    return data;
  }
  return {
    data: state.workspace === workspace ? state.data : empty,
    error,
    loading,
    reload,
    mutate,
  };
}
