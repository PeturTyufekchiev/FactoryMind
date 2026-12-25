import { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  Panel,
  Note,
  number,
  percent,
  DownloadButton,
  chartAxis as axis,
  chartTheme as c,
  tooltipStyle,
} from "../ui";
import { Verdict } from "../SimulationSummary";
import {
  actualCost,
  compareReplacement,
  numeric,
  type Asset,
  type AssetData,
  type ReplacementInput,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import {
  ActionForm,
  Input,
  Select,
  currencyCode,
  localDay,
  num,
  useTyped,
} from "./shared";
const financeFields = [
  ["purchasePrice", "Покупна цена"],
  ["residualValue", "Текуща остатъчна стойност"],
  ["laborRate", "Часова ставка за труд"],
  ["unitMargin", "Марж на годна единица"],
  ["electricityPrice", "Цена на електроенергия за kWh"],
  ["replacementPrice", "Цена на нова машина"],
  ["installationCost", "Монтаж и въвеждане"],
  ["annualRepair", "Очаквани бъдещи ремонти годишно"],
  ["replacementAnnualRepair", "Ремонти на новата машина годишно"],
  ["annualEnergyKwh", "Годишна енергия на старата kWh"],
  ["replacementAnnualEnergyKwh", "Годишна енергия на новата kWh"],
  ["annualOutput", "Годна продукция на старата годишно"],
  ["replacementAnnualOutput", "Годна продукция на новата годишно"],
  ["remainingLife", "Очакван остатъчен живот години"],
  ["replacementLife", "Очакван живот на новата години"],
  ["saleValue", "Приход от продажба на старата"],
  ["discountRate", "Дисконтов процент като дроб 0 до 1"],
] as const;
export function MaintenanceCosts({
  data,
  asset,
  mutate,
}: {
  data: MaintenanceData;
  asset?: Asset;
  mutate: Mutate;
}) {
  const [group, setGroup] = useState("machine");
  const finished = data.jobs.filter((j) => j.status === "completed");
  const costOf = new Map(data.costs.map((c) => [c.job_id, c]));
  const costs = finished.flatMap((j) => costOf.get(j.id) ?? []);
  const currencies = [...new Set(costs.map((c) => c.currency))];
  const [currency, setCurrency] = useState("EUR");
  const selected = costs.filter((c) => c.currency === currency);
  const sums = new Map<string, number>();
  let incomplete = 0;
  for (const c of selected) {
    const actual = actualCost(c),
      job = data.jobs.find((j) => j.id === c.job_id)!,
      day = job.completed_at ? localDay(job.completed_at) : "";
    if (actual === null) {
      incomplete++;
      continue;
    }
    const key =
      group === "machine"
        ? (data.assets.find((a) => a.id === job.asset_id)?.name ?? job.asset_id)
        : group === "month"
          ? day.slice(0, 7) || "Без дата"
          : group === "year"
            ? day.slice(0, 4) || "Без дата"
            : job.type === "preventive"
              ? "Профилактика"
              : job.type === "inspection"
                ? "Проверка"
                : "Аварийна";
    sums.set(key, (sums.get(key) ?? 0) + actual);
  }
  const chart = [...sums].map(([name, cost]) => ({ name, cost }));
  if (group === "month" || group === "year")
    chart.sort((a, b) => a.name.localeCompare(b.name));
  const stockValue = data.parts.reduce((sum, p) => {
    const price = data.prices.find(
      (v) => v.part_id === p.id && v.currency === currency,
    );
    return sum + (price ? Number(price.unit_price) * Number(p.quantity) : 0);
  }, 0);
  return (
    <>
      <Panel title="Отчетени разходи за поддръжка">
        <div className="am-toolbar">
          <Select
            label="Групиране на разходите"
            value={group}
            onChange={setGroup}
            options={[
              { id: "machine", name: "По машина" },
              { id: "month", name: "По месец" },
              { id: "year", name: "По година" },
              { id: "type", name: "По вид ремонт" },
            ]}
          />
          <Select
            label="Валута на анализа"
            value={currency}
            onChange={setCurrency}
            options={[
              ...new Set([
                "EUR",
                ...currencies,
                ...data.prices.map((p) => p.currency),
              ]),
            ].map((id) => ({ id, name: id }))}
          />
        </div>
        <div className="am-summary">
          <div>
            <span>Напълно отчетени ремонти</span>
            <strong>{selected.length - incomplete}</strong>
          </div>
          <div>
            <span>Пълни преки разходи</span>
            <strong>
              {number(
                chart.reduce((s, r) => s + r.cost, 0),
                2,
              )}{" "}
              {currency}
            </strong>
          </div>
          <div>
            <span>Складова стойност с известна цена</span>
            <strong>
              {number(stockValue, 2)} {currency}
            </strong>
          </div>
        </div>
        {incomplete > 0 && (
          <Note tone="warning">
            {incomplete} ремонта имат липсващи разходи и не участват в
            графиката. Неизвестните суми не са нули.
          </Note>
        )}
        <p className="micro muted">
          Складовата оценка включва само части с въведена цена в избраната
          валута. Валутите не се събират и не се конвертират автоматично.
        </p>
        {chart.length > 0 ? (
          <div style={{ height: 290 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="name" {...axis} />
                <YAxis {...axis} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--surface2)" }}
                />
                <Bar
                  dataKey="cost"
                  name={`Преки разходи ${currency}`}
                  fill={c.cyan}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={65}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="muted">Няма пълни отчетени разходи за графика.</p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ремонт</th>
                <th>Части</th>
                <th>Труд</th>
                <th>Външен сервиз</th>
                <th>Транспорт</th>
                <th>Други</th>
                <th>Преки общо</th>
                <th>Оценена загуба</th>
                <th>Общо въздействие</th>
              </tr>
            </thead>
            <tbody>
              {selected.map((c) => {
                const direct = actualCost(c);
                return (
                  <tr key={c.job_id}>
                    <td>#{data.jobs.find((j) => j.id === c.job_id)?.number}</td>
                    <td>{number(c.parts, 2)}</td>
                    <td>{number(c.labor, 2)}</td>
                    <td>{number(c.external, 2)}</td>
                    <td>{number(c.transport, 2)}</td>
                    <td>{number(c.extra, 2)}</td>
                    <td>{number(direct, 2)}</td>
                    <td>{number(c.estimated_loss, 2)}</td>
                    <td>
                      {number(
                        direct !== null && c.estimated_loss !== null
                          ? direct + Number(c.estimated_loss)
                          : null,
                        2,
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Note>
          Преки разходи = части + труд + външен сервиз + транспорт + други.
          Оценените загуби от престой са отделни допускания, не фактуриран
          разход.
        </Note>
      </Panel>
      {asset && (
        <>
          <FinancialParameters
            key={asset.id}
            asset={asset}
            values={
              data.finance.find((f) => f.asset_id === asset.id)?.data ?? {}
            }
            mutate={mutate}
          />
          <RepairOrReplace
            key={asset.id}
            asset={asset}
            values={
              data.finance.find((f) => f.asset_id === asset.id)?.data ?? {}
            }
          />
        </>
      )}
      <JobCostEntry
        key={asset?.id ?? "all"}
        data={data}
        asset={asset}
        mutate={mutate}
      />
    </>
  );
}
function FinancialParameters({
  asset,
  values,
  mutate,
}: {
  asset: Asset;
  values: AssetData;
  mutate: Mutate;
}) {
  const { typed, type, drop } = useTyped<AssetData[string]>();
  const draft: AssetData = { ...values, ...typed };
  const currency = typeof draft.currency === "string" ? draft.currency : "EUR";
  const query = encodeURIComponent(
    [asset.manufacturer, asset.model, "price industrial machine"]
      .filter(Boolean)
      .join(" "),
  );
  return (
    <Panel title={`Финансови параметри · ${asset.name}`}>
      <ActionForm
        label="Запази финансовите параметри"
        onSubmit={async () => {
          await mutate("save_asset_passport", {
            p_asset: asset.id,
            p_data: { ...draft, currency: currencyCode(currency) },
            p_revision: asset.revision,
            p_finance: true,
          });
          drop(typed);
        }}
      >
        <div className="am-fields">
          {financeFields.map(([key, label]) => (
            <Input
              key={key}
              label={label}
              type="number"
              value={draft[key] == null ? "" : String(draft[key])}
              onChange={(v) => type({ [key]: num(v) })}
            />
          ))}
          <Input
            label="Валута на машината"
            value={currency}
            onChange={(v) => type({ currency: v.toUpperCase() })}
            maxLength={3}
          />
          <Input
            label="Линк към офертата"
            value={typeof draft.quoteUrl === "string" ? draft.quoteUrl : ""}
            onChange={(v) => type({ quoteUrl: v })}
          />
          <Input
            label="Дата на проверка на цената"
            type="date"
            value={typeof draft.quoteDate === "string" ? draft.quoteDate : ""}
            onChange={(v) => type({ quoteDate: v || null })}
          />
        </div>
        <a
          className="button subtle"
          href={`https://www.google.com/search?q=${query}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Провери пазарни оферти
        </a>
        <Note>
          Цените се въвеждат от служител след проверка на източника и датата.
          Няма автоматично извличане на актуални цени, платен API или покупка.
          Остатъчната счетоводна стойност е контекст; реалният приход от
          продажба се въвежда отделно и не се брои два пъти.
        </Note>
      </ActionForm>
    </Panel>
  );
}
function RepairOrReplace({
  asset,
  values,
}: {
  asset: Asset;
  values: AssetData;
}) {
  const mapping: Record<string, string> = {
    newPrice: "replacementPrice",
    installation: "installationCost",
    sale: "saleValue",
    annualRepair: "annualRepair",
    newAnnualRepair: "replacementAnnualRepair",
    annualEnergy: "annualEnergyKwh",
    newAnnualEnergy: "replacementAnnualEnergyKwh",
    energyPrice: "electricityPrice",
    annualOutput: "annualOutput",
    newAnnualOutput: "replacementAnnualOutput",
    margin: "unitMargin",
    discount: "discountRate",
    remainingLife: "remainingLife",
    newLife: "replacementLife",
  };
  const [years, setYears] = useState("3"),
    [initial, setInitial] = useState("");
  // The saved parameters, except where something else was typed here.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const assumptions = Object.fromEntries(
    Object.entries(mapping).map(([key, source]) => [
      key,
      typed[key] ?? numeric(values, source)?.toString() ?? "",
    ]),
  );
  const currency = String(values.currency ?? "EUR");
  const labels: Record<string, string> = {
    newPrice: "Цена на новата машина",
    installation: "Монтаж на новата",
    sale: "Продажба на старата",
    annualRepair: "Бъдещи ремонти стара годишно",
    newAnnualRepair: "Бъдещи ремонти нова годишно",
    annualEnergy: "Енергия стара kWh годишно",
    newAnnualEnergy: "Енергия нова kWh годишно",
    energyPrice: "Цена за kWh",
    annualOutput: "Годна продукция стара годишно",
    newAnnualOutput: "Годна продукция нова годишно",
    margin: "Марж на годна единица",
    discount: "Дисконтов процент като дроб",
    remainingLife: "Остатъчен живот стара години",
    newLife: "Живот нова години",
  };
  let result: ReturnType<typeof compareReplacement> | null = null;
  let error = "";
  const complete =
    initial !== "" && Object.values(assumptions).every((v) => v.trim() !== "");
  const input = {
    years: Number(years),
    repairInitial: Number(initial),
    ...Object.fromEntries(
      Object.entries(assumptions).map(([k, v]) => [k, Number(v)]),
    ),
  } as ReplacementInput;
  if (complete)
    try {
      result = compareReplacement(input);
    } catch (e) {
      error = (e as Error).message;
    }
  return (
    <Panel title={`Ремонт или подмяна · ${asset.name}`}>
      <p className="micro muted">
        Всички парични допускания са в {currency}.
        Проверете еднаквата валута на офертите.
      </p>
      <div className="am-fields">
        <Select
          label="Период на сравнение години"
          value={years}
          onChange={setYears}
          options={["1", "3", "5", "10"].map((id) => ({ id, name: id }))}
        />
        <Input
          label="Цена на предстоящия ремонт сега"
          type="number"
          value={initial}
          onChange={setInitial}
        />
        {Object.entries(labels).map(([key, label]) => (
          <Input
            key={key}
            label={label}
            type="number"
            value={assumptions[key]}
            onChange={(v) => setTyped({ ...typed, [key]: v })}
          />
        ))}
      </div>
      {!complete && (
        <Note>
          Попълнете всички допускания. Въведете 0 само ако разходът или приходът
          действително е нулев.
        </Note>
      )}
      {error && <Note tone="warning">{error}</Note>}
      {result && (
        <>
          <Verdict
            way={result.npv > 0 ? 1 : 0}
            title={
              result.npv > 0
                ? "Подмяната е по-изгодна"
                : result.npv < 0
                  ? "Ремонтът е по-изгоден"
                  : "Двата избора са равни"
            }
          >
            {number(Math.abs(result.npv), 2)} {currency}{" "}
            <small>{`разлика в днешни пари за ${years} г.`}</small>
          </Verdict>
          <div className="table-wrap">
            <table className="compare-table">
              <thead>
                <tr>
                  <th>Показател</th>
                  <th>Ремонт и запазване</th>
                  <th>Подмяна</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>TCO за {years} г.</td>
                  <td>{number(result.repairTco, 2)}</td>
                  <td>{number(result.replaceTco, 2)}</td>
                </tr>
                <tr>
                  <td>Нетна полза от подмяна</td>
                  <td>Отправен сценарий</td>
                  <td>{number(result.net, 2)}</td>
                </tr>
                <tr>
                  <td>NPV на разликата</td>
                  <td>Отправен сценарий</td>
                  <td>{number(result.npv, 2)}</td>
                </tr>
                <tr>
                  <td>ROI върху допълнителната инвестиция</td>
                  <td>—</td>
                  <td>{percent(result.roi)}</td>
                </tr>
                <tr>
                  <td>Срок за изплащане години</td>
                  <td>—</td>
                  <td>
                    {result.payback === null
                      ? "Не се изплаща при тези допускания"
                      : number(result.payback, 2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.years}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="year" {...axis} />
                <YAxis {...axis} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--surface2)" }}
                  formatter={(v) => `${number(Number(v), 2)} ${currency}`}
                />
                <Legend
                  iconType="circle"
                  itemSorter={null}
                  iconSize={8}
                  wrapperStyle={{ fontSize: 12 }}
                />
                <Bar
                  name="TCO ремонт"
                  dataKey="repair"
                  fill="var(--warn-fill)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
                <Bar
                  name="TCO подмяна"
                  dataKey="replace"
                  fill={c.cyan}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Note>
            Това е сценарий, а не универсален праг. Историческите разходи са
            контекст и не се добавят повторно като бъдещ разход.
          </Note>
          <DownloadButton
            label="Изтегли финансовия сценарий"
            filename="factorymind-repair-replace.json"
            data={{
              asset: asset.id,
              assumptions: input,
              result,
              currency,
            }}
          />
        </>
      )}
      <p className="micro muted">
        Постоянни годишни допускания; TCO включва преки бъдещи разходи, NPV
        включва и разликата в годната продукция × марж. Няма автоматични валутни
        курсове, данъци или повторни инвестиции отвъд въведения живот. Периодът
        не може да надвишава живота на който и да е сценарий.
      </p>
    </Panel>
  );
}
function JobCostEntry({
  data,
  asset,
  mutate,
}: {
  data: MaintenanceData;
  asset?: Asset;
  mutate: Mutate;
}) {
  const [job, setJob] = useState(""),
    [draft, setDraft] = useState<Record<string, string>>({
      external: "",
      transport: "",
      extra: "",
      estimated_loss: "",
      currency: "EUR",
    }),
    [lost, setLost] = useState("");
  const finance = data.finance.find(
    (f) => f.asset_id === data.jobs.find((j) => j.id === job)?.asset_id,
  )?.data;
  const margin = finance ? numeric(finance, "unitMargin") : null;
  return (
    <Panel title="Допълване на отчетените разходи">
      <ActionForm
        label="Запази разходите на ремонта"
        onSubmit={async () => {
          if (!job) throw Error("Изберете ремонт.");
          currencyCode(draft.currency);
          await mutate("set_job_costs", {
            p_job: job,
            p_data: {
              ...Object.fromEntries(
                Object.entries(draft).map(([k, v]) => [
                  k,
                  k === "currency" ? v : num(v),
                ]),
              ),
            },
          });
        }}
      >
        <Select
          label="Ремонт за финансов отчет"
          value={job}
          onChange={(id) => {
            setJob(id);
            setLost("");
            const c = data.costs.find((c) => c.job_id === id);
            setDraft({
              external: c?.external?.toString() ?? "",
              transport: c?.transport?.toString() ?? "",
              extra: c?.extra?.toString() ?? "",
              estimated_loss: c?.estimated_loss?.toString() ?? "",
              currency: c?.currency ?? "EUR",
            });
          }}
          options={data.jobs
            .filter((j) => !asset || j.asset_id === asset.id)
            .map((j) => ({ id: j.id, name: `#${j.number} ${j.title}` }))}
          empty="Изберете ремонт"
        />
        <div className="am-fields">
          {[
            ["external", "Външен сервиз"],
            ["transport", "Транспорт"],
            ["extra", "Други разходи"],
            ["estimated_loss", "Оценени загуби от престой"],
          ].map(([key, label]) => (
            <Input
              key={key}
              label={label}
              type="number"
              value={draft[key]}
              onChange={(v) => setDraft({ ...draft, [key]: v })}
            />
          ))}
          <Input
            label="Валута на ремонта"
            value={draft.currency}
            onChange={(v) => setDraft({ ...draft, currency: v.toUpperCase() })}
          />
          <Input
            label="Оценена загубена годна продукция бр."
            type="number"
            value={lost}
            onChange={(v) => {
              setLost(v);
              if (v !== "" && margin !== null)
                setDraft({
                  ...draft,
                  estimated_loss: String(+(Number(v) * margin).toFixed(2)),
                });
            }}
          />
        </div>
        <p className="micro muted">
          Оценка на загубата = загубени годни изделия × въведен марж.{" "}
          {margin === null
            ? "Маржът липсва — автоматична оценка не се прави."
            : `Марж: ${margin}.`}{" "}
          Самият брой загубени изделия е въведено допускане.
        </p>
      </ActionForm>
    </Panel>
  );
}
