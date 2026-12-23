import { unlock } from "../../lib/achievements";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { PageHeading } from "../HistoricalPages";
import { Panel, Note } from "../ui";
import { useMaintenance } from "../../lib/maintenance";
import type { Business } from "../../lib/businesses";
import { assessCondition, type Incident } from "../../domain/maintenance";
import { AssetPassport } from "./AssetPassport";
import { Incidents } from "./Incidents";
import { WorkOrders, JobForm } from "./WorkOrders";
import { Parts } from "./Parts";
import { MaintenanceCalendar } from "./Calendar";
import { Notifications } from "./Notifications";
import { ConditionMonitoring, KnowledgeBase } from "./ConditionKnowledge";
import { MaintenanceCosts } from "./Costs";
const tabs = [
  ["assets", "Паспорти"],
  ["incidents", "Аварии и диагностика"],
  ["jobs", "Сервизни задачи"],
  ["parts", "Склад"],
  ["calendar", "Календар"],
  ["condition", "Състояние"],
  ["knowledge", "База знания"],
  ["alerts", "Известия"],
  ["costs", "Разходи и подмяна"],
];
/** What the address asks for: the section and, if it names one, the machine. */
function address() {
  const p = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  return {
    tab: p.get("tab") ?? "assets",
    machine: p.get("asset") ?? p.get("machine") ?? "",
  };
}
export function MaintenancePage({
  business,
  userId,
}: {
  business?: Business;
  userId?: string;
}) {
  const cloud = business?.storage === "cloud",
    admin = business?.role === "administrator",
    editable = admin || business?.role === "editor";
  const store = useMaintenance(cloud ? business.id : undefined, admin);
  const { data } = store;
  // Selected is a passport id, or the machine id a simulator link carries.
  const [tab, setTab] = useState(() => address().tab),
    [selected, setSelected] = useState(() => address().machine),
    [search, setSearch] = useState(""),
    [showArchived, setShowArchived] = useState(false),
    [incidentSeed, setIncidentSeed] = useState<Incident>(),
    [jobId, setJobId] = useState(""),
    [preventive, setPreventive] = useState("");
  useEffect(() => {
    if (selected) unlock("passport");
  }, [selected]);
  useEffect(() => {
    const listener = () => {
      const next = address();
      setTab(next.tab);
      if (next.machine) setSelected(next.machine);
    };
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  // What a new task starts from ends with its section, so coming back does not offer it again.
  const seedUsed = useRef(false);
  useEffect(() => {
    if (tab === "jobs") return;
    setPreventive("");
    if (seedUsed.current) setIncidentSeed(undefined);
    seedUsed.current = false;
  }, [tab]);
  const asset = data.assets.find((a) =>
    selected ? a.id === selected || a.machine_id === selected : a.active,
  );
  const assets = data.assets.filter(
    (a) =>
      (showArchived || a.active) &&
      (a.name + " " + a.manufacturer + " " + a.model + " " + a.id)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  /** Every change of section or machine goes through the address, so Back works. */
  function go(next: string, id = selected) {
    setTab(next);
    setSelected(id);
    window.location.hash = `maintenance?${new URLSearchParams({ tab: next, ...(id && { asset: id }) })}`;
  }
  return (
    <>
      <PageHeading
        eyebrow="МАШИНИ И ПОДДРЪЖКА"
        title="Сервиз"
        description="Реални технически записи, сервизна история и склад. Отделени от учебната симулация."
      />
      <Note>
        Примерите под полетата показват формат за попълване. Те не са записани
        измервания, цени или препоръки за вашата машина.
      </Note>
      <details className="am-onboarding">
        <summary>Как да започна с оборудването и сервиза?</summary>
        <ol>
          <li>
            Изберете фирмата и машината. Паспортите се създават автоматично от
            запазения Layout Editor.
          </li>
          <li>
            Admin или Editor попълва идентификацията, сервизните интервали и PDF
            документацията. Неизвестните стойности се оставят празни.
          </li>
          <li>
            При реален проблем регистрирайте авария. Прегледайте източниците в
            диагностиката; отговорен техник проверява предложенията.
          </li>
          <li>
            Editor или Admin създава задача, избира отговорник и срок. В склада
            се въвеждат и резервират необходимите части.
          </li>
          <li>
            След проверен ремонт въведете реално използваните количества, труда,
            причината и решението. Приключването изписва частите веднъж и
            обновява историята.
          </li>
          <li>
            Проверявайте календара и камбанката. Admin допълва действителните
            разходи и финансовите допускания; непопълнените суми не се приемат
            за нула.
          </li>
        </ol>
        <p>
          Вашата роля:{" "}
          {admin
            ? "Администратор — технически операции, финанси и настройки на известията."
            : editable
              ? "Редактор — паспорти, документи, задачи, склад и потвърдени технически решения."
              : "Оператор — технически преглед, регистриране на аварии и измервания."}
        </p>
      </details>
      {!cloud ? (
        <Note>
          Изберете облачна фирмена фабрика и влезте с нейния профил. Тук не се
          показват измислени сервизни записи за публичните демонстрации.
        </Note>
      ) : (
        <>
          <div className="am-summary">
            <div>
              <span>Активни паспорти</span>
              <strong>{data.assets.filter((a) => a.active).length}</strong>
            </div>
            <div>
              <span>Незавършени задачи</span>
              <strong>
                {
                  data.jobs.filter(
                    (j) => !["completed", "cancelled"].includes(j.status),
                  ).length
                }
              </strong>
            </div>
            <div>
              <span>Регистрирани аварии</span>
              <strong>{data.incidents.length}</strong>
            </div>
            <button
              className="button subtle"
              onClick={() => void store.reload()}
            >
              <RefreshCw size={15} /> Обнови
            </button>
          </div>
          <div className="am-tabs" role="tablist" aria-label="Сервизни модули">
            {tabs
              .filter(([id]) => id !== "costs" || admin)
              .map(([id, label]) => (
                <button
                  role="tab"
                  aria-selected={tab === id}
                  className={tab === id ? "active" : ""}
                  key={id}
                  onClick={() => {
                    go(id);
                    setPreventive("");
                  }}
                >
                  {label}
                </button>
              ))}
          </div>
          {store.error && <Note tone="error">{store.error}</Note>}
          {store.stale && (
            <Note tone="warning">
              Записът е приет, но списъците не се обновиха. Натиснете „Обнови“.
            </Note>
          )}
          {store.loading && (
            <p role="status" className="muted">
              Зареждане на сервизните записи…
            </p>
          )}
          {!store.error && (
            <>
              <div className="am-toolbar">
                <label>
                  Избрана машина
                  <select
                    aria-label="Избрана сервизна машина"
                    value={asset?.id ?? ""}
                    onChange={(e) => go(tab, e.target.value)}
                  >
                    {data.assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.active ? "" : " · архив"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {tab === "assets" && (
                <>
                  <Panel title="Регистър на машините">
                    <div className="am-toolbar">
                      <input
                        aria-label="Търси паспорт"
                        placeholder="Например: MCH-001 или модел на машина"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      <label className="am-consent">
                        <input
                          type="checkbox"
                          checked={showArchived}
                          onChange={(e) => setShowArchived(e.target.checked)}
                        />{" "}
                        Покажи архивираните
                      </label>
                    </div>
                    <div className="asset-grid">
                      {assets.map((a) => {
                        const state = assessCondition(a, data.observations);
                        return (
                          <button
                            className={`asset-card ${asset?.id === a.id ? "selected" : ""}`}
                            key={a.id}
                            onClick={() => go(tab, a.id)}
                          >
                            <span
                              className={`asset-condition risk-${state.risk}`}
                            >
                              {state.label}
                            </span>
                            <h3>{a.name}</h3>
                            <p>
                              {a.manufacturer || "Базова машина"} {a.model}
                            </p>
                            <small>
                              {a.id.slice(0, 8)} ·{" "}
                              {a.active ? "В линията" : "Архив"}
                            </small>
                          </button>
                        );
                      })}
                    </div>
                    {!data.assets.length && !store.loading && (
                      <p className="muted">
                        Няма паспорти. Запазете фабричната конфигурация след
                        прилагане на миграциите за оборудване.
                      </p>
                    )}
                  </Panel>
                  {asset ? (
                    <AssetPassport
                      key={asset.id}
                      asset={asset}
                      data={data}
                      editable={editable}
                      admin={admin}
                      mutate={store.mutate}
                    />
                  ) : (
                    selected &&
                    !store.loading && (
                      <Note tone="warning">
                        Паспортът от адреса не е достъпен в избраната фирма.
                        Проверете профила и фирмата; QR не заобикаля правата.
                      </Note>
                    )
                  )}
                </>
              )}
              {tab === "incidents" && (
                <Incidents
                  data={data}
                  asset={asset}
                  editable={editable}
                  mutate={store.mutate}
                  onCreateJob={(incident) => {
                    setIncidentSeed(incident);
                    setJobId("");
                    go("jobs");
                  }}
                />
              )}
              {tab === "jobs" && (
                <>
                  {preventive && editable ? (
                    <JobForm
                      key={preventive}
                      data={data}
                      workspace={business.id}
                      userId={userId}
                      mutate={store.mutate}
                      job={{
                        asset_id: preventive,
                        type: "preventive",
                        title: "Планирана профилактика",
                        priority: "medium",
                        status: "planned",
                      }}
                    />
                  ) : (
                    <WorkOrders
                      key={incidentSeed?.id ?? jobId}
                      data={data}
                      workspace={business.id}
                      editable={editable}
                      admin={admin}
                      userId={userId}
                      mutate={store.mutate}
                      seed={incidentSeed}
                      initialJob={jobId}
                      onCreated={() => (seedUsed.current = true)}
                      onNew={() => {
                        setIncidentSeed(undefined);
                        setJobId("");
                      }}
                    />
                  )}
                </>
              )}
              {tab === "parts" && (
                <Parts
                  data={data}
                  workspace={business.id}
                  editable={editable}
                  admin={admin}
                  mutate={store.mutate}
                />
              )}
              {tab === "calendar" && (
                <MaintenanceCalendar
                  data={data}
                  workspace={business.id}
                  editable={editable}
                  mutate={store.mutate}
                  onAsset={(id) => go("assets", id)}
                  onDelivery={() => go("parts")}
                  onJob={(job) => {
                    setJobId(job.id);
                    go("jobs");
                  }}
                />
              )}
              {tab === "condition" && (
                <ConditionMonitoring
                  data={data}
                  asset={asset}
                  mutate={store.mutate}
                />
              )}
              {tab === "knowledge" && (
                <KnowledgeBase
                  data={data}
                  editable={editable}
                  mutate={store.mutate}
                />
              )}
              {tab === "alerts" && (
                <Notifications
                  data={data}
                  workspace={business.id}
                  editable={editable}
                  mutate={store.mutate}
                  onAsset={(id) => go("assets", id)}
                  onIncident={(address) => {
                    window.location.hash = `maintenance?${address}`;
                  }}
                  onJob={(id) => {
                    setJobId(id);
                    go("jobs");
                  }}
                  onParts={() => go("parts")}
                  onPreventive={(id) => {
                    setPreventive(id);
                    go("jobs");
                  }}
                />
              )}
              {tab === "costs" &&
                (admin ? (
                  <MaintenanceCosts
                    data={data}
                    asset={asset}
                    mutate={store.mutate}
                  />
                ) : (
                  <Note>Финансовите показатели са достъпни само за Admin.</Note>
                ))}
            </>
          )}
        </>
      )}
    </>
  );
}
