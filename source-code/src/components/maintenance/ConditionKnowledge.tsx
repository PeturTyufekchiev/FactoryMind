import { useState } from "react";
import { Panel, Note } from "../ui";
import { assessCondition, type Asset } from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import { ActionForm, Input, Select, localDate } from "./shared";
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
                options={Object.entries({
                  hours: "Натрупани часове",
                  temperature: "Температура",
                  vibration: "Вибрации",
                  energy: "Енергия",
                  speed: "Скорост",
                }).map(([id, name]) => ({ id, name }))}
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
                {data.observations
                  .filter((o) => o.asset_id === asset.id)
                  .sort((a, b) => b.measured_at.localeCompare(a.measured_at))
                  .map((o) => (
                    <tr key={o.id}>
                      <td>{localDate(o.measured_at)}</td>
                      <td>{o.metric}</td>
                      <td>
                        {o.value} {o.unit}
                      </td>
                      <td>{o.source}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
export function KnowledgeBase({
  data,
  editable,
  mutate,
}: {
  data: MaintenanceData;
  editable: boolean;
  mutate: Mutate;
}) {
  const [search, setSearch] = useState(""),
    [maker, setMaker] = useState(""),
    [model, setModel] = useState(""),
    [code, setCode] = useState(""),
    [confirmedOnly, setConfirmedOnly] = useState(false),
    [error, setError] = useState("");
  const records = data.knowledge.filter(
    (k) =>
      (!maker || k.manufacturer === maker) &&
      (!model || k.model.toLowerCase().includes(model.toLowerCase())) &&
      (!code || k.code.toLowerCase().includes(code.toLowerCase())) &&
      (!confirmedOnly || k.confirmed) &&
      (k.symptoms + " " + k.cause + " " + k.solution + " " + k.category)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <Panel title="Вътрешна база знания">
      <div className="am-fields">
        <Input label="Търси в решенията" value={search} onChange={setSearch} />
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
            {k.manufacturer} {k.model} · {k.code}
          </h3>
          <small>
            {k.category} · задача {k.job_id}
          </small>
          <p>Симптоми: {k.symptoms}</p>
          <p>Причина: {k.cause}</p>
          <p>Решение: {k.solution}</p>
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
              onClick={async () => {
                try {
                  await mutate("vote_repair_knowledge", {
                    p_id: k.id,
                    p_helpful: true,
                  });
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Полезно решение
            </button>
            <button
              className="button subtle"
              onClick={async () => {
                try {
                  await mutate("vote_repair_knowledge", {
                    p_id: k.id,
                    p_helpful: false,
                  });
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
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
          Няма съвпадащи записи. Добавянето се предлага след приключен ремонт.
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
