import { useState } from "react";
import { Empty, Panel, Note } from "../ui";
import {
  assessCondition,
  metrics,
  numeric,
  type Asset,
  type Observation,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import { ActionForm, Input, Select, localDate, options } from "./shared";
export function ConditionMonitoring({
  data,
  asset,
  mutate,
}: {
  data: MaintenanceData;
  asset?: Asset;
  mutate: Mutate;
}) {
  const [metric, setMetric] = useState("temperature"),
    [value, setValue] = useState(""),
    [source, setSource] = useState(""),
    [date, setDate] = useState(
      new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16),
    );
  const units: Record<string, string> = {
    hours: "h",
    temperature: "°C",
    vibration: "mm/s",
    energy: "kWh",
    speed: "бр./мин.",
  };
  const assessment = asset ? assessCondition(asset, data.observations) : null;
  const readings = data.observations
    .filter((o) => o.asset_id === asset?.id)
    .sort((a, b) => b.measured_at.localeCompare(a.measured_at));
  const over = (o: Observation) => {
    const limit = asset && numeric(asset.data, `${o.metric}Limit`);
    return limit != null && o.unit === units[o.metric] && Number(o.value) >= limit;
  };
  return (
    <>
      <Panel title="Състояние и превантивна поддръжка">
        <Note>
          Няма свързани IoT сензори. Показват се само въведени измервания,
          сервизни интервали и исторически записи. Статусът не е доказано
          прогнозиране на бъдещи аварии.
        </Note>
        {asset && assessment ? (
          <>
            <h3>{asset.name}</h3>
            <span className={`asset-condition risk-${assessment.risk}`}>
              {assessment.label}
            </span>
            {assessment.reasons.map((r) => (
              <p key={r}>{r}</p>
            ))}
            {assessment.risk < 0 && (
              <p className="muted">
                Въведете работни часове, сервизен срок или измервания и
                обосновани прагове от производителя в паспорта.
              </p>
            )}
          </>
        ) : (
          <p>Изберете машина.</p>
        )}
      </Panel>
      {asset && (
        <Panel title="Реално техническо измерване">
          <ActionForm
            label="Запиши измерването"
            onSubmit={async () => {
              await mutate("record_asset_observation", {
                p_asset: asset.id,
                p_metric: metric,
                p_value: Number(value),
                p_unit: units[metric],
                p_source: source,
                p_date: new Date(date).toISOString(),
              });
              setValue("");
            }}
          >
            <div className="am-fields">
              <Select
                label="Измерван показател"
                value={metric}
                onChange={setMetric}
                options={options(metrics)}
              />
              <Input
                label={`Измерена стойност ${units[metric]}`}
                type="number"
                required
                value={value}
                onChange={setValue}
              />
              <Input
                label="Дата и час на измерването"
                type="datetime-local"
                required
                value={date}
                onChange={setDate}
              />
              <Input
                label="Източник на измерването"
                required
                value={source}
                onChange={setSource}
              />
            </div>
          </ActionForm>
          {readings.length === 0 ? (
            <p className="muted">Още няма измервания за тази машина.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Показател</th>
                    <th>Стойност</th>
                    <th>Източник</th>
                  </tr>
                </thead>
                <tbody>
                  {readings.map((o) => (
                    <tr key={o.id}>
                      <td>{localDate(o.measured_at)}</td>
                      <td>{metrics[o.metric]}</td>
                      <td>
                        {o.value} {o.unit}{" "}
                        {over(o) && <span className="badge red">Достигнат праг</span>}
                      </td>
                      <td>{o.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}
export function KnowledgeBase({
  data,
  editable,
  mutate,
  onJobs,
}: {
  data: MaintenanceData;
  editable: boolean;
  mutate: Mutate;
  onJobs: () => void;
}) {
  const [search, setSearch] = useState(""),
    [maker, setMaker] = useState(""),
    [model, setModel] = useState(""),
    [code, setCode] = useState(""),
    [confirmedOnly, setConfirmedOnly] = useState(false),
    [error, setError] = useState("");
  async function vote(p_id: string, p_helpful: boolean) {
    setError("");
    try {
      await mutate("vote_repair_knowledge", { p_id, p_helpful });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  // A solution outlives its work order.
  const jobNumber = (id: string | null) =>
    data.jobs.find((j) => j.id === id)?.number;
  const records = data.knowledge.filter(
    (k) =>
      (!maker || k.manufacturer === maker) &&
      (!model || k.model.toLowerCase().includes(model.toLowerCase())) &&
      (!code || k.code.toLowerCase().includes(code.toLowerCase())) &&
      (!confirmedOnly || k.confirmed) &&
      [k.symptoms, k.cause, k.solution, k.category, k.manufacturer, k.model, k.code]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const narrowed = [maker, model, code].filter(Boolean).length;
  if (!data.knowledge.length)
    return (
      <Panel title="Вътрешна база знания">
        <Empty>
          <p>
            Тук се събират решенията от ремонтите: какво се е случило, защо и
            какво е помогнало. Първото се добавя от приключена задача, с „Добави
            решението в базата знания“.
          </p>
          <button className="button subtle" onClick={onJobs}>
            Към задачите
          </button>
        </Empty>
      </Panel>
    );
  return (
    <Panel title="Вътрешна база знания">
      <Input label="Търси в решенията" value={search} onChange={setSearch} />
      <details className="knowledge-filters">
        <summary>
          Търсене по машина и код{narrowed > 0 && <b>{narrowed}</b>}
        </summary>
        <div className="am-fields">
          <Select
            label="Производител в базата знания"
            value={maker}
            onChange={setMaker}
            options={[...new Set(data.knowledge.map((k) => k.manufacturer))].map(
              (name) => ({ id: name, name: name || "Не е въведен" }),
            )}
            empty="Всички"
          />
          <Input
            label="Модел в базата знания"
            value={model}
            onChange={setModel}
          />
          <Input
            label="Код за грешка в базата знания"
            value={code}
            onChange={setCode}
          />
        </div>
      </details>
      <label className="am-consent">
        <input
          type="checkbox"
          checked={confirmedOnly}
          onChange={(e) => setConfirmedOnly(e.target.checked)}
        />{" "}
        Само потвърдени от отговорен техник
      </label>
      {error && <Note tone="error">{error}</Note>}
      {records.map((k) => (
        <article className="am-record" key={k.id}>
          <span className={`badge ${k.confirmed ? "success" : "amber"}`}>
            {k.confirmed ? "Потвърден случай" : "Непроверено предложение"}
          </span>
          <h3>
            {[`${k.manufacturer} ${k.model}`.trim(), k.code]
              .filter(Boolean)
              .join(" · ") || "Без код"}
          </h3>
          <small>
            {k.category}
            {k.category && jobNumber(k.job_id) && " · "}
            {jobNumber(k.job_id) && <>Задача #{jobNumber(k.job_id)}</>}
          </small>
          <dl className="knowledge-case">
            <div>
              <dt>Симптоми</dt>
              <dd>{k.symptoms}</dd>
            </div>
            <div>
              <dt>Причина</dt>
              <dd>{k.cause}</dd>
            </div>
            <div className={k.confirmed ? "answer confirmed" : "answer"}>
              <dt>Решение</dt>
              <dd>{k.solution}</dd>
            </div>
          </dl>
          <p className="micro">
            Оценки:{" "}
            {
              data.votes.filter((v) => v.knowledge_id === k.id && v.helpful)
                .length
            }{" "}
            полезно ·{" "}
            {
              data.votes.filter((v) => v.knowledge_id === k.id && !v.helpful)
                .length
            }{" "}
            за уточнение
          </p>
          <div className="button-group">
            <button
              className="button subtle"
              onClick={() => void vote(k.id, true)}
            >
              Полезно решение
            </button>
            <button
              className="button subtle"
              onClick={() => void vote(k.id, false)}
            >
              Нуждае се от уточнение
            </button>
          </div>
          {editable && (
            <details>
              <summary>Редакция и техническо потвърждение</summary>
              <KnowledgeEditor record={k} mutate={mutate} />
            </details>
          )}
        </article>
      ))}
      {!records.length && (
        <p className="muted">
          Няма решение, което да отговаря на търсенето.
        </p>
      )}
    </Panel>
  );
}
function KnowledgeEditor({
  record,
  mutate,
}: {
  record: MaintenanceData["knowledge"][number];
  mutate: Mutate;
}) {
  const [cause, setCause] = useState(record.cause),
    [solution, setSolution] = useState(record.solution),
    [confirmed, setConfirmed] = useState(false);
  return (
    <ActionForm
      label="Запази потвърденото решение"
      disabled={!confirmed}
      onSubmit={async () => {
        await mutate("confirm_repair_knowledge", {
          p_id: record.id,
          p_cause: cause,
          p_solution: solution,
        });
      }}
    >
      <Input
        label="Уточнена причина"
        value={cause}
        onChange={setCause}
        required
      />
      <Input
        label="Уточнено решение"
        value={solution}
        onChange={setSolution}
        required
      />
      <label className="am-consent">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />{" "}
        Отговорен техник потвърждава решението.
      </label>
    </ActionForm>
  );
}
