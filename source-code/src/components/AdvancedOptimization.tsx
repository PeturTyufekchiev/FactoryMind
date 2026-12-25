import { useEffect, useRef, useState } from "react";
import type { SimConfig } from "../domain/simulation";
import type {
  OptimizationOptions,
  optimizeScenarios,
} from "../domain/optimization";
import { Panel, Field, Note, number, DownloadButton } from "./ui";
import { Delta } from "./SimulationSummary";
/** What each aim is ranked by: its value, and its column in the table, which a phone keeps. */
const aims = {
  output: { value: "good", column: 3 },
  scrap: { value: "scrap", column: 6 },
  downtime: { value: "downtimeMinutes", column: 7 },
} as const;
/** The difference with the base, to one digit after the point as the number beside it. */
const change = (value: number, base: number) => Math.round((value - base) * 10) / 10;
/** Variants shown before "show all": the best are first. */
const FIRST = 10;
export function AdvancedOptimization({
  config,
  onLoad,
}: {
  config: SimConfig;
  onLoad: (config: SimConfig) => void;
}) {
  const [options, setOptions] = useState<Record<string, string>>({
      rateIncrease: "20",
      repairReduction: "25",
      repetitions: "3",
      budget: "",
      capacityCost: "",
      repairCost: "",
      minimumGood: "0",
    }),
    [objective, setObjective] = useState("output"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<ReturnType<typeof optimizeScenarios>>(),
    [all, setAll] = useState(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const labels: Record<string, string> = {
    rateIncrease: "Увеличение на капацитет %",
    repairReduction: "Намаляване на ремонта %",
    repetitions: "Повторения с различни seed",
    budget: "Инвестиционен бюджет",
    capacityCost: "Цена на една промяна на капацитет",
    repairCost: "Цена на една промяна на ремонт",
    minimumGood: "Минимум добра продукция във всяко повторение",
  };
  // The aim of the shown ranking; the field above may already say another.
  const aim = aims[result?.options.objective ?? "output"];
  function run() {
    worker.current?.terminate();
    setResult(undefined);
    setAll(false);
    setError("");
    if (Object.values(options).some((v) => v.trim() === "")) {
      setError(
        "Въведете разходите и бюджета. Нула се използва само като изрично допускане.",
      );
      return;
    }
    setBusy(true);
    const engine = new Worker(
      new URL("../lib/optimization.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.current = engine;
    engine.onmessage = (e) => {
      setBusy(false);
      engine.terminate();
      if (e.data.error) setError(e.data.error);
      else setResult(e.data.result);
    };
    engine.onerror = () => {
      setBusy(false);
      setError("Изчислението не завърши. Намалете размера на експеримента.");
      engine.terminate();
    };
    engine.postMessage({
      config,
      options: {
        ...Object.fromEntries(
          Object.entries(options).map(([k, v]) => [k, Number(v)]),
        ),
        rateIncrease: Number(options.rateIncrease) / 100,
        repairReduction: Number(options.repairReduction) / 100,
        objective,
      } as OptimizationOptions,
    });
  }
  return (
    <Panel title="Разширено търсене на подобрения">
      <Note>
        Проверяват се единични и двойни промени с еднакъв набор seed за всеки
        вариант. Разходите са ваши допускания в една и съща валута. Това не
        доказва глобален оптимум или статистическа увереност.
      </Note>
      <div className="am-fields">
        <Field label="Цел на разширеното търсене">
          <select
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
          >
            <option value="output">Добра продукция</option>
            <option value="downtime">Засегнато време</option>
            <option value="scrap">Брак</option>
          </select>
        </Field>
        {Object.entries(labels).map(([key, label]) => (
          <Field key={key} label={label}>
            <input
              aria-label={label}
              type="number"
              min="0"
              value={options[key]}
              onChange={(e) =>
                setOptions({ ...options, [key]: e.target.value })
              }
            />
          </Field>
        ))}
      </div>
      <div className="button-group">
        <button className="button primary" disabled={busy} onClick={run}>
          {busy ? "Изчисляване…" : "Сравни комбинациите"}
        </button>
        {busy && (
          <button
            className="button subtle"
            onClick={() => {
              worker.current?.terminate();
              setBusy(false);
            }}
          >
            Спри изчислението
          </button>
        )}
      </div>
      {error && <Note tone="error">{error}</Note>}
      {result && (
        <>
          {JSON.stringify(result.configuration) !== JSON.stringify(config) && (
            <Note tone="warning">
              Класацията е за настройките преди последната промяна. Пуснете
              сравнението отново за текущите.
            </Note>
          )}
          <p className="search-count">
            {result.evaluated} варианта · {result.options.repetitions}{" "}
            повторения · {result.excludedByBudget} извън бюджета
          </p>
          <p className="micro">
            База: средно {number(result.baseline.good, 1)} добри изделия.
            Диапазонът и отклонението описват само изпробваните повторения.
          </p>
          <DownloadButton
            filename="factorymind-optimization.json"
            data={{ ...result, assumptions: true }}
          />
          <div className="table-wrap">
            <table className="compare-table search-table" data-column={aim.column}>
              <thead>
                <tr>
                  <th>Вариант</th>
                  <th>Инвестиция</th>
                  <th>Средно добри</th>
                  <th>Мин. – макс.</th>
                  <th>Стандартно отклонение</th>
                  <th>Брак</th>
                  <th>Засегнати мин.</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {result.ranked.slice(0, all ? undefined : FIRST).map((candidate, i) => (
                  <tr
                    key={i}
                    className={
                      i === 0 && candidate[aim.value] !== result.baseline[aim.value]
                        ? "best"
                        : undefined
                    }
                  >
                    <td>
                      {i + 1}. {candidate.name}
                    </td>
                    <td>{number(candidate.investment, 2)}</td>
                    <td>
                      {number(candidate.good, 1)}{" "}
                      <Delta
                        value={change(candidate.good, result.baseline.good)}
                        higher={true}
                      />
                    </td>
                    <td>
                      {candidate.minimumGood} – {candidate.maximumGood}
                    </td>
                    <td>{number(candidate.deviation, 2)}</td>
                    <td>
                      {number(candidate.scrap, 1)}{" "}
                      <Delta
                        value={change(candidate.scrap, result.baseline.scrap)}
                        higher={false}
                      />
                    </td>
                    <td>
                      {number(candidate.downtimeMinutes, 1)}{" "}
                      <Delta
                        value={change(candidate.downtimeMinutes, result.baseline.downtimeMinutes)}
                        higher={false}
                      />
                    </td>
                    <td>
                      <button
                        className="button subtle"
                        onClick={() => onLoad(candidate.config)}
                      >
                        Зареди
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!all && result.ranked.length > FIRST && (
            <button className="button subtle" onClick={() => setAll(true)}>
              Покажи всички
            </button>
          )}
          {!result.ranked.length && (
            <p>Няма вариант, който изпълнява всички ограничения.</p>
          )}
        </>
      )}
    </Panel>
  );
}
