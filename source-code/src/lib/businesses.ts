import { useCallback, useEffect, useState, useRef } from "react";
import { supabase, can, type Role } from "./auth";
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
  files: BusinessFiles;
  role: Role;
  storage: "local" | "cloud";
  revision: number;
}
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
                  parseBusinessFiles(r.business.files),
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
        .select("id,profile,csv_files,revision"),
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
        const profile = validateFactoryProfile(r.profile),
          files = r.csv_files as BusinessFiles;
        if (Object.keys(files).length)
          validateBusinessProfileData(profile, parseBusinessFiles(files));
        const role = members?.find((m) => m.workspace_id === r.id)?.role;
        if (
          role !== "operator" &&
          role !== "administrator" &&
          role !== "editor"
        )
          return [];
        return [
          {
            id: r.id,
            profile,
            files,
            role,
            storage: "cloud" as const,
            revision: r.revision,
          },
        ];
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
    setStatus("cloud");
  }, [userId]);
  useEffect(() => {
    setItems([]);
    setStatus("loading");
    void reload();
    return () => {
      request.current++;
    };
  }, [reload]);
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
    let revision = b.revision + 1;
    if (b.storage === "cloud" && supabase) {
      const { data, error } = await supabase.rpc("save_business", {
        p_workspace: b.id,
        p_profile: profile,
        p_revision: b.revision,
      });
      if (error)
        throw Error(
          error.code === "40001"
            ? "Друг администратор е променил фабриката. Презаредете преди запис."
            : error.message,
        );
      revision = data;
    }
    const next = { ...b, profile, revision };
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
  return {
    items: loadedFor === userId ? items : [],
    status,
    error,
    mayCreate,
    create,
    save,
    activateFiles,
    reload,
  };
}
