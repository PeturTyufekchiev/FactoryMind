import { useEffect, useState } from "react";
import { Monitor, Trash2, Users } from "lucide-react";
import { validateConfig, type SimConfig } from "../domain/simulation";
import { useFactory } from "../lib/factory-context";
import { confirmTranslated, uiLocale } from "../i18n/translate";
import { plainMessage } from "../lib/server-messages";
import { Note } from "./ui";
import {
  belongsToLibrary,
  canDeleteScenario,
  currentUserId,
  deleteScenario,
  fetchAuthorNames,
  fetchScenarioLibrary,
  setScenarioShared,
  type LibraryScenario,
  type ScenarioWorkspace,
} from "../lib/scenario-library";

/** A scenario kept only in this browser's storage. */
export interface BrowserScenario {
  id: string;
  name: string;
  config: SimConfig;
  created: string;
}

function savedOn(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(uiLocale());
}

/**
 * One library for the user's scenarios: their own (in the cloud or in this
 * browser) and the ones colleagues shared with this factory's team.
 */
export function MyScenarios({
  cloud,
  workspace,
  browserItems,
  onDeleteBrowserItem,
  onLoad,
  refreshKey,
}: {
  cloud: boolean;
  workspace: ScenarioWorkspace | null;
  browserItems: BrowserScenario[];
  onDeleteBrowserItem: (id: string) => void;
  onLoad: (config: SimConfig, name: string) => void;
  refreshKey: number;
}) {
  const factory = useFactory();
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<LibraryScenario[]>([]);
  const [authors, setAuthors] = useState(new Map<string, string>());
  const [error, setError] = useState("");
  // An empty list proves nothing when it did not load.
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(cloud);

  async function load() {
    if (!cloud) return;
    setBusy(true);
    setError("");
    try {
      const me = await currentUserId();
      const all = await fetchScenarioLibrary();
      setUserId(me);
      setItems(
        all.filter((s) =>
          belongsToLibrary(s, factory.id, workspace?.id ?? null, me),
        ),
      );
      setFailed(false);
      if (workspace) setAuthors(await fetchAuthorNames(workspace.id));
    } catch (e) {
      setItems([]);
      setFailed(true);
      setError(
        `Сценариите не се заредиха: ${plainMessage((e as Error).message)}`,
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, [factory.id, workspace?.id, refreshKey]);

  function open(config: SimConfig, name: string) {
    try {
      validateConfig(config);
      if (config.factoryId && config.factoryId !== factory.id)
        throw Error("Сценарият е за друга фабрика.");
      onLoad(structuredClone(config), name);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function run(action: () => Promise<void>) {
    let refused = "";
    try {
      await action();
    } catch (e) {
      refused = plainMessage((e as Error).message);
    }
    await load();
    if (refused) setError(refused);
  }
  function share(id: string, shared: boolean, workspaceId: string) {
    // The box answers at once; the list that comes back has the last word.
    setItems((all) =>
      all.map((s) => (s.id === id ? { ...s, shared, workspaceId } : s)),
    );
    void run(() => setScenarioShared(id, shared, workspaceId));
  }

  const mine = items.filter((s) => s.ownerId === userId);
  const team = items.filter((s) => s.ownerId !== userId);

  return (
    <section className="scenario-library" aria-label="Моите сценарии">
      <div className="scenario-library-head">
        <h3>Моите сценарии</h3>
        {cloud && (
          <button
            className="text-button"
            disabled={busy}
            onClick={() => void load()}
          >
            {busy ? "Зареждане…" : "Обнови"}
          </button>
        )}
      </div>
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
      {!mine.length && !browserItems.length && !busy && !failed && (
        <p className="micro muted">
          Още нямате запазени сценарии за тази фабрика.
        </p>
      )}
      {mine.map((s) => (
        <div className="scenario-row" key={s.id}>
          <button className="scenario-row-name" onClick={() => open(s.configuration, s.name)}>
            <strong>{s.name}</strong>
            <small>{savedOn(s.createdAt)}</small>
          </button>
          {workspace && (
            <label className="micro scenario-share">
              <input
                type="checkbox"
                checked={s.shared && s.workspaceId === workspace.id}
                onChange={(e) => share(s.id, e.target.checked, workspace.id)}
              />{" "}
              Сподели с екипа на фабриката
            </label>
          )}
          <button
            aria-label={`Изтрий ${s.name}`}
            className="icon-button"
            onClick={() => {
              if (
                confirmTranslated(
                  "Да изтрия ли този сценарий? Това не може да се върне.",
                )
              )
                void run(() => deleteScenario(s.id));
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {browserItems.map((s) => (
        <div className="scenario-row" key={s.id}>
          <button className="scenario-row-name" onClick={() => open(s.config, s.name)}>
            <strong>{s.name}</strong>
            <small>
              <Monitor size={11} /> Само в този браузър · {savedOn(s.created)}
            </small>
          </button>
          <button
            aria-label={`Изтрий ${s.name}`}
            className="icon-button"
            onClick={() => {
              if (
                confirmTranslated(
                  "Да изтрия ли този сценарий? Това не може да се върне.",
                )
              )
                onDeleteBrowserItem(s.id);
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {workspace && (
        <>
          <h4 className="scenario-library-subhead">
            <Users size={14} /> Споделени от екипа
          </h4>
          {!team.length && !busy && !failed && (
            <p className="micro muted">
              Колегите още не са споделили сценарии.
            </p>
          )}
          {team.map((s) => (
            <div className="scenario-row" key={s.id}>
              <button className="scenario-row-name" onClick={() => open(s.configuration, s.name)}>
                <strong>{s.name}</strong>
                <small>
                  {authors.get(s.ownerId) || "Колега"} · {savedOn(s.createdAt)}
                </small>
              </button>
              {canDeleteScenario(s, userId, workspace) && (
                <button
                  aria-label={`Изтрий ${s.name}`}
                  className="icon-button"
                  onClick={() => {
                    if (
                      confirmTranslated(
                        "Да изтрия ли този сценарий за целия екип? Това не може да се върне.",
                      )
                    )
                      void run(() => deleteScenario(s.id));
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
