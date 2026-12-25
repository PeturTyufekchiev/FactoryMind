import { useState } from "react";
import { supabase } from "../lib/auth";
import type { Business } from "../lib/businesses";
import { forgetDatasets } from "../lib/dataset-versions";
import { Collapsible } from "./ManualEntry";
import { HoldButton, Panel, Note } from "./ui";
export function DangerZone({
  business,
  email,
  onLogout,
}: {
  business?: Business;
  email: string;
  onLogout: () => Promise<void>;
}) {
  const [choice, setChoice] = useState<"account" | "business" | null>(null),
    [confirmation, setConfirmation] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const expected = choice === "business" ? business?.profile.id : email;
  async function remove() {
    if (!supabase || confirmation !== expected || busy) return;
    setBusy(true);
    setError("");
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error } = await supabase.rpc(
        choice === "business" ? "delete_business" : "delete_my_account",
        choice === "business"
          ? { p_workspace: business?.id, p_confirmation: confirmation }
          : { p_confirmation: confirmation },
      );
      if (error)
        throw Error(
          ["PGRST202", "42883"].includes(error.code)
            ? "Изтриването още не е активирано в базата. Няма изтрити данни."
            : error.message,
        );
      if (user) {
        for (const key of Object.keys(localStorage))
          if (key.startsWith("factorymind.") && key.includes(user.id))
            localStorage.removeItem(key);
        await new Promise<void>((resolve, reject) => {
          const request = indexedDB.open("factorymind-businesses", 1);
          request.onupgradeneeded = () =>
            request.result.createObjectStore("workspaces", { keyPath: "key" });
          request.onerror = () =>
            reject(Error("Локалното хранилище не е достъпно."));
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("workspaces", "readwrite");
            const cursor = tx.objectStore("workspaces").openCursor();
            cursor.onsuccess = () => {
              const item = cursor.result;
              if (!item) return;
              if (
                item.value.userId === user.id &&
                (choice === "account" ||
                  item.value.business?.id === business?.id)
              )
                item.delete();
              item.continue();
            };
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => {
              db.close();
              reject(Error("Локалното изчистване не успя."));
            };
          };
        });
        await forgetDatasets(
          user.id,
          choice === "business" ? business?.id : undefined,
        );
      }
      if (choice === "account") await onLogout();
      window.location.assign("/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const content = (
    <>
      {business && (
        <p className="muted">
          Необратими действия. Изтриването на фабрика премахва облачното ѝ
          пространство, CSV, конфигурация, лого, членства, покани и свързаните
          сценарии. Акаунтите на колегите остават.
        </p>
      )}
      <p className="micro muted">
        Изтриването на личния акаунт премахва профила, личните импорти и
        сценарии и всички фирмени пространства, които притежавате. Споделените
        чужди фабрики остават. Локални копия на други устройства и резервни
        копия на доставчика не могат да бъдат изтрити от този браузър.
      </p>
      <div className="button-group">
        {business?.role === "administrator" && business.storage === "cloud" && (
          <button
            className="button danger"
            onClick={() => {
              setChoice("business");
              setConfirmation("");
            }}
          >
            Изтрий фабриката / фирмата
          </button>
        )}
        <button
          className="button danger"
          onClick={() => {
            setChoice("account");
            setConfirmation("");
          }}
        >
          Изтрий моя акаунт
        </button>
      </div>
      {choice && (
        <div
          className="danger-confirm"
          role="region"
          aria-label="Потвърждение за окончателно изтриване"
        >
          <strong>
            {choice === "business"
              ? `Изтриване на ${business?.profile.name}`
              : "Изтриване на акаунта и притежаваните фирми"}
          </strong>
          <p>
            Няма възстановяване от приложението. За потвърждение въведете точно:{" "}
            <b>{expected}</b>
          </p>
          <input
            aria-label="Текст за потвърждение на изтриването"
            value={confirmation}
            disabled={busy}
            onChange={(e) => setConfirmation(e.target.value)}
          />
          <div className="button-group">
            <HoldButton
              disabled={busy || confirmation !== expected}
              onConfirm={() => void remove()}
            >
              {busy ? "Изтриване…" : "Задръжте, за да изтриете окончателно"}
            </HoldButton>
            <button
              className="button subtle"
              disabled={busy}
              onClick={() => setChoice(null)}
            >
              Отказ
            </button>
          </div>
        </div>
      )}
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
    </>
  );
  // Someone who has no factory yet came to start, not to delete.
  return business ? (
    <Panel title="Изтриване на данни" className="danger-zone">
      {content}
    </Panel>
  ) : (
    <Collapsible title="Изтриване на профила" hint="Ако сте се отказали.">
      {content}
    </Collapsible>
  );
}
