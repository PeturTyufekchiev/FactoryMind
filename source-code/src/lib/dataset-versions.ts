import type { BusinessFiles } from "../domain/onboarding";
import type { FactoryProfile } from "../domain/factories";
export interface DatasetVersion {
  id: string;
  owner: string;
  workspace: string;
  name: string;
  created: string;
  files: BusinessFiles;
  source: FactoryProfile["source"];
}
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("factorymind-data-versions", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("versions", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(Error("Архивът на наборите не е достъпен."));
  });
}
export async function archiveDataset(
  version: Omit<DatasetVersion, "id" | "created">,
) {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("versions", "readwrite");
      tx.objectStore("versions").add({
        ...version,
        id: crypto.randomUUID(),
        created: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(Error("Няма място за архив. Данните не са активирани."));
    });
  } finally {
    db.close();
  }
}
export async function datasetVersions(
  owner: string,
  workspace: string,
): Promise<DatasetVersion[]> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction("versions")
        .objectStore("versions")
        .getAll();
      request.onsuccess = () =>
        resolve(
          request.result
            .filter(
              (v: DatasetVersion) =>
                v.owner === owner && v.workspace === workspace,
            )
            .sort((a: DatasetVersion, b: DatasetVersion) =>
              b.created.localeCompare(a.created),
            ),
        );
      request.onerror = () => reject(Error("Архивът не се зареди."));
    });
  } finally {
    db.close();
  }
}
/** Removes a person's archived data sets from this browser: one company's, or all of them. */
export async function forgetDatasets(owner: string, workspace?: string) {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("versions", "readwrite");
      const cursor = tx.objectStore("versions").openCursor();
      cursor.onsuccess = () => {
        const item = cursor.result;
        if (!item) return;
        const version: DatasetVersion = item.value;
        if (
          version.owner === owner &&
          (!workspace || version.workspace === workspace)
        )
          item.delete();
        item.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(Error("Локалното изчистване не успя."));
    });
  } finally {
    db.close();
  }
}
