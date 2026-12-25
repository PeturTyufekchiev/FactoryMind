import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./auth";
import { uiLocale } from "../i18n/translate";
import { plainMessage } from "./server-messages";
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
import {
  changedBy,
  maintenanceLists,
  type MaintenanceList,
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
  /** null: the server did not say. */
  scheduler: boolean | null;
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
  scheduler: null,
};
const newest =
  (column: string) =>
  (a: Record<string, unknown>, b: Record<string, unknown>) =>
    String(b[column] ?? "").localeCompare(String(a[column] ?? ""));
const byName = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  String(a.name).localeCompare(String(b.name), uiLocale(), { numeric: true });
/** The database gives the rows by their random ids, which only suits reading in parts. */
const order: Partial<
  Record<
    MaintenanceList,
    (a: Record<string, unknown>, b: Record<string, unknown>) => number
  >
> = {
  assets: byName,
  parts: byName,
  jobs: (a, b) => Number(b.number) - Number(a.number),
  incidents: newest("occurred_at"),
  observations: newest("measured_at"),
  movements: newest("created_at"),
  purchases: newest("created_at"),
  knowledge: newest("created_at"),
};
const everyList = Object.keys(maintenanceLists) as MaintenanceList[];
/** One list of the open company, in parts of 500 rows. */
async function read(
  list: MaintenanceList,
  workspace: string,
  wanted: () => boolean,
) {
  const source: { table: string; key?: string[]; parent?: string } =
    maintenanceLists[list];
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += 500) {
    let query = supabase!
      .from(source.table)
      .select(source.parent ? `*,${source.parent}!inner(workspace_id)` : "*")
      .eq(
        source.parent ? `${source.parent}.workspace_id` : "workspace_id",
        workspace,
      );
    for (const column of source.key ?? ["id"]) query = query.order(column);
    const { data, error } = await query.range(offset, offset + 499);
    if (error) throw Error(plainMessage(error.message));
    rows.push(...(data as unknown as Record<string, unknown>[]));
    if (data.length < 500 || !wanted())
      return order[list] ? rows.sort(order[list]) : rows;
  }
}
export function useMaintenance(workspace?: string, admin = false) {
  const [state, setState] = useState<{
    workspace?: string;
    data: MaintenanceData;
  }>({ data: empty });
  const [error, setError] = useState(""),
    [stale, setStale] = useState(false),
    [loadedFor, setLoadedFor] = useState<string>(),
    [loading, setLoading] = useState(false);
  const generation = useRef(0);
  const sequence = useRef(0);
  /** The newest request for each list: an older answer must not replace it. */
  const latest = useRef<Partial<Record<MaintenanceList, number>>>({});
  const load = useCallback(
    async (
      wanted: MaintenanceList[],
      also: Promise<Partial<MaintenanceData>> = Promise.resolve({}),
    ) => {
      const request = ++sequence.current;
      const lists = wanted.filter(
        (l) => admin || !("money" in maintenanceLists[l]),
      );
      for (const l of lists) latest.current[l] = request;
      const current = (l: MaintenanceList) => latest.current[l] === request;
      try {
        const [rest, ...rows] = await Promise.all([
          also,
          ...lists.map((l) => read(l, workspace!, () => current(l))),
        ]);
        const fresh = lists.flatMap((l, i) =>
          current(l) ? [[l, rows[i]] as const] : [],
        );
        if (!fresh.length) return;
        setState((previous) => ({
          workspace,
          data: {
            ...(previous.workspace === workspace ? previous.data : empty),
            ...rest,
            ...Object.fromEntries(fresh),
          },
        }));
      } catch (e) {
        if (lists.some(current)) throw e;
      }
    },
    [workspace, admin],
  );
  const reload = useCallback(async () => {
    const request = ++generation.current;
    setError("");
    setStale(false);
    if (!workspace || !supabase) {
      setState({ workspace, data: empty });
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      await load(
        everyList,
        Promise.all([
          supabase.rpc("maintenance_team", { p_workspace: workspace }),
          supabase.rpc("maintenance_scheduler_status"),
        ]).then(([members, scheduler]) => ({
          members: members.data ?? [],
          scheduler: scheduler.error ? null : scheduler.data === true,
        })),
      );
      if (request === generation.current) setLoadedFor(workspace);
    } catch (e) {
      if (request !== generation.current) return;
      // What is already on the page stays: "Обнови" without a connection must not empty it.
      setError((e as Error).message || "Сервизните данни не се заредиха.");
    }
    if (request === generation.current) setLoading(false);
  }, [workspace, load]);
  useEffect(() => {
    setState({ workspace, data: empty });
    void reload();
    return () => {
      generation.current++;
      latest.current = {};
    };
  }, [reload]);
  // The bell read a notice, or a new one came, while this page is open.
  useEffect(() => {
    if (!workspace || !supabase) return;
    const ask = (lists: MaintenanceList[]) => () =>
      void load(lists).catch(() => setStale(true));
    const read = ask(["reads"]),
      came = ask(["notices", "incidents", "jobs"]);
    window.addEventListener("factorymind-notice-read", read);
    window.addEventListener("factorymind-notice-new", came);
    return () => {
      window.removeEventListener("factorymind-notice-read", read);
      window.removeEventListener("factorymind-notice-new", came);
    };
  }, [workspace, load]);
  async function mutate(name: string, payload: Record<string, unknown>) {
    if (!supabase || !workspace) throw Error("Изберете облачна фабрика.");
    const { data, error } = await supabase.rpc(name, payload);
    if (error) throw Error(plainMessage(error.message));
    const lists = changedBy[name] ?? everyList;
    // It is saved. A form that got an error now would send the same thing again.
    await load(lists).catch(() => setStale(true));
    if (lists.includes("notices") || lists.includes("reads"))
      window.dispatchEvent(new Event("factorymind-notifications"));
    return data;
  }
  return {
    data: state.workspace === workspace ? state.data : empty,
    error,
    stale,
    loading,
    /** Until then an empty list means "not known", not "none". */
    loaded: loadedFor === workspace,
    reload,
    mutate,
  };
}
