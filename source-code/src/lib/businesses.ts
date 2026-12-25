import { useCallback, useEffect, useState, useRef } from "react";
import { supabase, can, type Role } from "./auth";
import type { ManualShift } from "../domain/manual-entry";
import { sameJson } from "./draft";
import {
  validateFactoryProfile,
  type FactoryProfile,
} from "../domain/factories";
import {
  parseBusinessFiles,
  validateBusinessProfileData,
  type BusinessFiles,
} from "../domain/onboarding";
export interface Business {
  id: string;
  profile: FactoryProfile;
  /** null means "not loaded yet"; an empty object means "this company has no data". */
  files: BusinessFiles | null;
  role: Role;
  storage: "local" | "cloud";
  revision: number;
}
/** A company whose data is here: only this one may be shown as full or empty, or saved over. */
export type OpenBusiness = Business & { files: BusinessFiles };
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("factorymind-businesses", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("workspaces", { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(Error("Локалното хранилище е недостъпно."));
    req.onblocked = () =>
      reject(Error("Затворете другите стари табове и опитайте пак."));
  });
}
async function localRecords(userId: string): Promise<Business[]> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const req = db
        .transaction("workspaces")
        .objectStore("workspaces")
        .getAll();
      req.onsuccess = () =>
        resolve(
          req.result
            .filter((r: { userId: string }) => r.userId === userId)
            .flatMap((r: { business: Business }) => {
              try {
                const p = validateFactoryProfile(r.business.profile);
                validateBusinessProfileData(
                  p,
                  parseBusinessFiles(r.business.files!),
                );
                return [{ ...r.business, profile: p }];
              } catch {
                return [];
              }
            }),
        );
      req.onerror = () => reject(Error("Локалните фабрики не се заредиха."));
    });
  } finally {
    db.close();
  }
}
async function putLocal(userId: string, business: Business) {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("workspaces", "readwrite");
      tx.objectStore("workspaces").put({
        key: `${userId}:${business.profile.id}`,
        userId,
        business,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          Error(
            "Няма място за локален запис. Изтеглете файловете или използвайте облачното пространство.",
          ),
        );
    });
  } finally {
    db.close();
  }
}
type Row = { id: string; profile: unknown; csv_files?: unknown; revision: number };
/** A stored company as the app uses it; throws when its data cannot be read. */
function readRow(r: Row, role: Role): Business {
  const profile = validateFactoryProfile(r.profile),
    files = (r.csv_files ?? null) as BusinessFiles | null;
  if (files && Object.keys(files).length)
    validateBusinessProfileData(profile, parseBusinessFiles(files));
  return { id: r.id, profile, files, role, storage: "cloud", revision: r.revision };
}
const conflict = (error: { code?: string } | null) => error?.code === "40001";
export function useBusinesses(userId: string | undefined) {
  const request = useRef(0);
  const [loadedFor, setLoadedFor] = useState<string | undefined>(undefined);
  const [items, setItems] = useState<Business[]>([]),
    [status, setStatus] = useState<
      "loading" | "cloud" | "local" | "migration" | "error"
    >("loading"),
    [error, setError] = useState(""),
    [mayCreate, setMayCreate] = useState(false);
  const reload = useCallback(async () => {
    const generation = ++request.current;
    setStatus("loading");
    setItems([]);
    setLoadedFor(userId);
    setError("");
    if (!userId) {
      setMayCreate(false);
      setStatus("local");
      return;
    }
    let locals: Business[] = [];
    try {
      locals = await localRecords(userId);
    } catch (e) {
      setError((e as Error).message);
    }
    if (generation !== request.current) return;
    if (!supabase) {
      setItems(locals);
      setStatus("local");
      return;
    }
    const [remote, access, creation] = await Promise.all([
      supabase
        .from("business_workspaces")
        .select("id,profile,revision"),
      supabase.rpc("my_business_access"),
      supabase.rpc("can_create_business"),
    ]);
    let members = access.data as { workspace_id: string; role: Role }[] | null;
    let memberError = access.error;
    // Keep the running two-role installation usable until migration 003 is applied.
    if (access.error && ["PGRST202", "42883"].includes(access.error.code)) {
      const legacy = await supabase
        .from("business_members")
        .select("workspace_id,role")
        .eq("user_id", userId);
      members = legacy.data;
      memberError = legacy.error;
    }
    const { data, error: remoteError } = remote;
    if (generation !== request.current) return;
    setMayCreate(
      creation.error
        ? ["PGRST202", "42883"].includes(creation.error.code)
        : creation.data === true,
    );
    if (remoteError || memberError) {
      const issue = remoteError ?? memberError;
      setItems(locals);
      setStatus(
        ["PGRST205", "42P01"].includes(issue?.code ?? "")
          ? "migration"
          : "error",
      );
      if (!["PGRST205", "42P01"].includes(issue?.code ?? ""))
        setError("Облачните фабрики не се заредиха. Опитайте отново.");
      return;
    }
    const invalid: string[] = [];
    const cloud = (data ?? []).flatMap((r) => {
      try {
        const role = members?.find((m) => m.workspace_id === r.id)?.role;
        if (
          role !== "operator" &&
          role !== "administrator" &&
          role !== "editor"
        )
          return [];
        return [readRow({ ...r, csv_files: null }, role)];
      } catch (e) {
        invalid.push((e as Error).message);
        return [];
      }
    });
    if (invalid.length)
      setError(
        `${invalid.length} фирмени конфигурации са невалидни: ${invalid[0]}`,
      );
    setItems([
      ...cloud,
      ...locals.filter(
        (l) => !cloud.some((c) => c.profile.id === l.profile.id),
      ),
    ]);
    // A company that cannot be read is not the same as having none.
    setStatus(invalid.length && !cloud.length ? "error" : "cloud");
  }, [userId]);
  useEffect(() => {
    setItems([]);
    setStatus("loading");
    void reload();
    return () => {
      request.current++;
    };
  }, [reload]);
  const current = useRef(items);
  current.current = items;
  /** Newer content, or the data of a company that came without it. */
  const take = useCallback((next: Business) => {
    setItems((previous) =>
      previous.map((item) =>
        item.id !== next.id ||
        item.revision > next.revision ||
        (item.revision === next.revision && (item.files || !next.files))
          ? item
          : sameJson(item.profile, next.profile)
            ? { ...next, profile: item.profile }
            : next,
      ),
    );
  }, []);
  /** The list comes without data; it is loaded when a company is opened. */
  const loadFiles = useCallback(async (b: Business) => {
    if (!supabase) return;
    const generation = request.current;
    const { data: row } = await supabase
      .from("business_workspaces")
      .select("id,profile,csv_files,revision")
      .eq("id", b.id)
      .single();
    if (generation !== request.current) return;
    if (!row?.csv_files)
      throw Error("Няма връзка с данните на фабриката. Опитайте отново.");
    take(readRow(row, b.role));
  }, []);
  /**
   * Takes in what colleagues saved meanwhile, without the loading screen. An
   * unchanged profile keeps its identity, so open forms are not reset.
   */
  const sync = useCallback(async () => {
    const cloud = current.current.filter((b) => b.storage === "cloud");
    if (!supabase || !cloud.length) return;
    const generation = request.current;
    const { data } = await supabase
      .from("business_workspaces")
      .select("id,revision")
      .in(
        "id",
        cloud.map((b) => b.id),
      );
    if (!data || generation !== request.current) return;
    // Deleted, stopped, or the person was taken out of the team while it was open.
    const lost = cloud.filter((b) => !data.some((r) => r.id === b.id));
    if (lost.length) {
      setItems((previous) => previous.filter((i) => !lost.some((b) => b.id === i.id)));
      setError(
        `Вече нямате достъп до „${lost.map((b) => b.profile.name).join("“, „")}“. Обърнете се към администратора.`,
      );
    }
    const changed = cloud.filter((b) =>
      data.some((r) => r.id === b.id && r.revision > b.revision),
    );
    for (const b of changed) {
      const { data: row } = await supabase
        .from("business_workspaces")
        .select<string, Row>(
          b.files ? "id,profile,csv_files,revision" : "id,profile,revision",
        )
        .eq("id", b.id)
        .single();
      if (!row || generation !== request.current) return;
      try {
        take(readRow(row, b.role));
      } catch {
        /* The next full load reports unreadable data. */
      }
    }
  }, []);
  useEffect(() => {
    const check = () => document.visibilityState === "visible" && void sync();
    const timer = window.setInterval(check, 60_000);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [sync]);
  async function create(profile: FactoryProfile, files: BusinessFiles) {
    const generation = request.current;
    if (!userId) throw Error("Влезте с администраторски профил.");
    validateBusinessProfileData(profile, parseBusinessFiles(files));
    if (status === "cloud" && supabase) {
      const { data, error } = await supabase.rpc("create_business", {
        p_profile: profile,
        p_csv_files: files,
      });
      if (error) throw Error(error.message);
      if (generation !== request.current)
        throw Error(
          "Сесията е променена. Влезте отново, за да заредите фабриката.",
        );
      const b: Business = {
        id: data,
        profile,
        files,
        role: "administrator",
        storage: "cloud",
        revision: 1,
      };
      setItems((previous) => [...previous, b]);
      return b;
    }
    const b: Business = {
      id: crypto.randomUUID(),
      profile,
      files,
      role: "administrator",
      storage: "local",
      revision: 1,
    };
    await putLocal(userId, b);
    if (generation !== request.current) throw Error("Сесията е променена.");
    setItems((previous) => [...previous, b]);
    return b;
  }
  async function save(b: Business, profile: FactoryProfile) {
    const generation = request.current;
    if (!can(b.role, "layout"))
      throw Error("Нужен е администратор или редактор на тази фабрика.");
    validateFactoryProfile(profile);
    let revision = b.revision + 1,
      files = b.files;
    if (b.storage === "cloud" && supabase) {
      const send = (p_revision: number) =>
        supabase!.rpc("save_business", {
          p_workspace: b.id,
          p_profile: profile,
          p_revision,
        });
      let { data, error } = await send(b.revision);
      if (conflict(error)) {
        // A colleague's shift also moves the revision, but not the profile.
        const { data: row } = await supabase
          .from("business_workspaces")
          .select("id,profile,csv_files,revision")
          .eq("id", b.id)
          .single();
        if (row && sameJson(validateFactoryProfile(row.profile), b.profile)) {
          files = b.files && (row.csv_files as BusinessFiles);
          ({ data, error } = await send(row.revision));
        }
      }
      if (error)
        throw Error(
          conflict(error)
            ? "Друг администратор е променил фабриката. Презаредете преди запис."
            : error.message,
        );
      revision = data;
    }
    const next = { ...b, profile, files, revision };
    if (b.storage === "local") await putLocal(userId!, next);
    if (generation !== request.current)
      throw Error("Сесията е променена. Презаредете фабриката.");
    setItems((previous) => previous.map((r) => (r.id === b.id ? next : r)));
  }
  async function activateFiles(
    b: Business,
    files: BusinessFiles,
    source: FactoryProfile["source"],
  ) {
    if (b.role !== "administrator") throw Error("Administrator required");
    // This replaces everything the company has, so what it has must be known.
    if (!b.files)
      throw Error("Данните на фабриката още се зареждат. Опитайте след малко.");
    const generation = request.current;
    const profile = validateFactoryProfile({ ...b.profile, source });
    validateBusinessProfileData(profile, parseBusinessFiles(files));
    let revision = b.revision + 1;
    if (b.storage === "cloud" && supabase) {
      const result = await supabase.rpc("save_business", {
        p_workspace: b.id,
        p_profile: profile,
        p_revision: b.revision,
        p_csv_files: files,
      });
      if (conflict(result.error)) {
        await sync();
        throw Error(
          "Междувременно колега е записал промяна. Данните тук вече са обновени. Натиснете бутона още веднъж.",
        );
      }
      if (result.error) throw Error(result.error.message);
      revision = result.data;
    }
    const next = { ...b, profile, files, revision };
    if (b.storage === "local") await putLocal(userId!, next);
    if (generation !== request.current) throw Error("Session changed");
    setItems((previous) =>
      previous.map((item) => (item.id === b.id ? next : item)),
    );
  }
  /** One shift from any member; the server writes the row and the name. */
  async function addShift(
    b: Business,
    shift: ManualShift,
    again: boolean,
    stop: { reason: string; machine: string },
  ) {
    if (!supabase) throw Error("Няма връзка със сървъра.");
    const { data, error } = await supabase.rpc("add_shift", {
      p_workspace: b.id,
      p_date: shift.date,
      p_shift: shift.shift,
      p_planned_minutes: shift.plannedMinutes,
      p_speed: shift.speed,
      p_total: shift.total,
      p_scrap: shift.total! - shift.good!,
      p_stop_minutes: shift.unplannedStopMinutes ?? 0,
      p_reason: stop.reason,
      p_machine: stop.machine,
      p_again: again,
    });
    if (error)
      throw Object.assign(
        Error(
          ({
            "42501": "Нямате достъп до тази фабрика. Обърнете се към администратора.",
            "55000": "Първата смяна се въвежда от администратора на фабриката.",
            "22023": "Проверете датата и числата.",
            PGRST202: "Въвеждането на смени от екипа още не е включено.",
          }[error.code] ??
            "Смяната не се записа. Числата остават тук, опитайте отново."),
        ),
        { code: error.code },
      );
    const saved = data as {
      added: boolean;
      revision: number;
      files: BusinessFiles;
    };
    // Only our own row moved the revision by one. Anything else holds a change
    // that is not here yet: the revision stays behind, so sync() fetches it.
    const ours = saved.added && saved.revision === b.revision + 1;
    setItems((previous) =>
      previous.map((item) =>
        item.id === b.id && item.revision < saved.revision
          ? {
              ...item,
              files: item.files && { ...item.files, ...saved.files },
              revision: ours ? saved.revision : item.revision,
            }
          : item,
      ),
    );
    if (!ours) void sync();
    return saved.added;
  }
  return {
    items: loadedFor === userId ? items : [],
    status,
    error,
    mayCreate,
    loadFiles,
    create,
    save,
    activateFiles,
    addShift,
    reload,
    sync,
  };
}
