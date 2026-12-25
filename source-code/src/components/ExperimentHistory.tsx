import { useEffect, useState } from "react";
import type { SimConfig, SimState } from "../domain/simulation";
import {
  ENGINE_VERSION,
  validateConfig,
  conservation,
} from "../domain/simulation";
import { supabase } from "../lib/auth";
import { formatCountdown } from "../domain/repair-progress";
import { Panel, Note, download, number } from "./ui";
import { Download } from "lucide-react";
import { uiLocale } from "../i18n/translate";
interface Experiment {
  id: string;
  created_at: string;
  name: string;
  configuration: SimConfig;
  result: {
    state: SimState;
    baseline?: SimState;
    factoryId: string;
    kind?: string;
    assumptions: true;
  };
}
const savedAt = (item: Experiment) =>
  new Date(item.created_at).toLocaleString(uiLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
function Result({
  label,
  now,
  before,
}: {
  label: string;
  now: number;
  before?: number;
}) {
  return (
    <span className="experiment-result">
      <b>
        {before !== undefined && before !== now && (
          <>
            <s>{number(before)}</s> →{" "}
          </>
        )}
        {number(now)}
      </b>
      <small>{label}</small>
    </span>
  );
}
export function ExperimentHistory({
  config,
  state,
}: {
  config: SimConfig;
  state: SimState;
}) {
  const [items, setItems] = useState<Experiment[]>([]),
    [loaded, setLoaded] = useState(!supabase),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [owner, setOwner] = useState(""),
    [name, setName] = useState("Експеримент");
  const scope = `factorymind.experiments.${owner || "reference"}.${config.factoryId}`;
  useEffect(() => {
    let active = true;
    setItems([]);
    supabase?.auth.getUser().then(({ data }) => {
      if (active) setOwner(data.user?.id ?? "");
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    setItems([]);
    if (supabase) return;
    try {
      setItems(JSON.parse(localStorage.getItem(scope) ?? "[]"));
    } catch {
      setError("Локалната история не се зареди.");
    }
  }, [scope]);
  async function load() {
    setError("");
    if (!supabase) return;
    setBusy(true);
    try {
      const scenarios = await supabase
        .from("simulation_scenarios")
        .select("id,name,configuration,created_at")
        .eq("owner_id", owner)
        .order("created_at", { ascending: false })
        .limit(100);
      if (scenarios.error) throw scenarios.error;
      const filtered = (scenarios.data ?? []).filter(
        (s) => s.configuration?.factoryId === config.factoryId,
      );
      if (!filtered.length) {
        setItems([]);
        setLoaded(true);
        return;
      }
      const results = await supabase
        .from("simulation_results")
        .select("id,scenario_id,result,created_at")
        .in(
          "scenario_id",
          filtered.map((s) => s.id),
        )
        .order("created_at", { ascending: false })
        .limit(100);
      if (results.error) throw results.error;
      setItems(
        (results.data ?? []).flatMap((result) => {
          const scenario = filtered.find((s) => s.id === result.scenario_id);
          return scenario &&
            result.result?.factoryId === config.factoryId &&
            result.result?.state
            ? [
                {
                  ...result,
                  name: scenario.name,
                  configuration: scenario.configuration,
                },
              ]
            : [];
        }),
      );
      setLoaded(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      validateConfig(config);
      if (!conservation(state)) throw Error("Нарушен материален баланс.");
      if (!name.trim()) throw Error("Въведете име.");
      const result = {
        state: structuredClone(state),
        factoryId: config.factoryId!,
        assumptions: true as const,
      };
      if (supabase) {
        if (!owner) throw Error("Необходим е вход.");
        const scenario = await supabase
          .from("simulation_scenarios")
          .insert({ owner_id: owner, name: name.trim(), configuration: config })
          .select("id")
          .single();
        if (scenario.error) throw scenario.error;
        const inserted = await supabase
          .from("simulation_results")
          .insert({
            scenario_id: scenario.data.id,
            result,
            engine_version: ENGINE_VERSION,
          });
        if (inserted.error) {
          await supabase
            .from("simulation_scenarios")
            .delete()
            .eq("id", scenario.data.id);
          throw inserted.error;
        }
        await load();
      } else {
        const next = [
          {
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            name: name.trim(),
            configuration: config,
            result,
          },
          ...items,
        ].slice(0, 20);
        localStorage.setItem(scope, JSON.stringify(next));
        setItems(next);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="История на експериментите">
      <p className="micro muted">
        {supabase
          ? "Снимка на пробен резултат, не реално измерване. Виждате само своите, до 100 последни."
          : "Снимка на пробен резултат, не реално измерване. Пазят се последните 20, само в този браузър."}
      </p>
      <div className="am-toolbar">
        <label>
          Име на експеримента
          <input
            aria-label="Име на експеримента"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          className="button primary"
          disabled={busy || !state.seconds}
          onClick={() => void save()}
        >
          Запази резултата
        </button>
        {supabase && (
          <button
            className="button subtle"
            disabled={busy || !owner}
            onClick={() => void load()}
          >
            Зареди историята
          </button>
        )}
      </div>
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
      {loaded && !items.length && !error && (
        <p className="micro muted">
          Още няма запазени резултати за тази фабрика.
        </p>
      )}
      {!!items.length && (
        <ul className="experiment-list">
          {items.map((item) => {
            const { state, baseline } = item.result;
            return (
              <li key={item.id} className="scenario-row experiment-row">
                <span className="experiment-name">
                  <strong>{item.name}</strong>
                  <small>
                    {savedAt(item)}
                    {baseline ? " · сравнение с базата" : ""}
                  </small>
                </span>
                <Result label="добри" now={state.good} before={baseline?.good} />
                <Result label="брак" now={state.scrap} before={baseline?.scrap} />
                <span className="experiment-result">
                  <b>{formatCountdown(state.seconds)}</b>
                  <small>време</small>
                </span>
                <button
                  className="icon-button"
                  aria-label={`Изтегли ${item.name}`}
                  title="Изтегли"
                  onClick={() =>
                    download(
                      `experiment-${item.id}.json`,
                      JSON.stringify(item, null, 2),
                    )
                  }
                >
                  <Download size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
