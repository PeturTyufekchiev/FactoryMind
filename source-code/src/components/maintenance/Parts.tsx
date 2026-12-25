import { useState } from "react";
import { Panel, Note, number } from "../ui";
import { purchaseStatuses, stockState, type Part } from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import {
  ActionForm,
  Input,
  Select,
  currencyCode,
  num,
  localDate,
  options,
} from "./shared";
import { readLogo } from "../../domain/branding";
/** The reasons the database writes by itself; the rest were typed by a person. */
const reasonName = (reason: string) =>
  reason === "Used in completed repair"
    ? "Използвана при ремонт"
    : reason.startsWith("Receipt for purchase request")
      ? "Доставка по заявка"
      : reason;
export function Parts({
  data,
  workspace,
  editable,
  admin,
  mutate,
}: {
  data: MaintenanceData;
  workspace: string;
  editable: boolean;
  admin: boolean;
  mutate: Mutate;
}) {
  const [search, setSearch] = useState(""),
    [machine, setMachine] = useState(""),
    [selected, setSelected] = useState<Part>(),
    [part, setPart] = useState(""),
    [quantity, setQuantity] = useState(""),
    [direction, setDirection] = useState("1"),
    [reason, setReason] = useState(""),
    [request, setRequest] = useState(() => crypto.randomUUID());
  const [purchasePart, setPurchasePart] = useState(""),
    [purchaseQty, setPurchaseQty] = useState(""),
    [arrival, setArrival] = useState(""),
    [purchaseNote, setPurchaseNote] = useState("");
  const parts = data.parts.filter(
    (p) =>
      (p.name + " " + p.catalogue + " " + p.manufacturer + " " + p.category)
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!machine || p.compatible_assets.includes(machine)),
  );
  return (
    <>
      <Panel title="Резервни части и консумативи">
        <div className="am-toolbar">
          <input
            aria-label="Търси резервна част"
            placeholder="Например: PART-001 или резервен лагер"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            label="Съвместима машина"
            value={machine}
            onChange={setMachine}
            options={data.assets.map((a) => ({ id: a.id, name: a.name }))}
            empty="Всички машини"
          />
          {editable && (
            <button
              className="button subtle"
              onClick={() => setSelected(undefined)}
            >
              Нова част
            </button>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Част</th>
                <th>Налична</th>
                <th>Резервирана</th>
                <th>Свободна</th>
                <th>Статус</th>
                <th>Място</th>
                {admin && <th>Единична цена</th>}
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => {
                const stock = stockState(p, data.reservations),
                  price = data.prices.find((v) => v.part_id === p.id);
                return (
                  <tr key={p.id}>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => setSelected(p)}
                      >
                        {p.name}
                      </button>
                      <small className="block muted">
                        {p.catalogue}
                        {p.manufacturer && ` · ${p.manufacturer}`}
                      </small>
                    </td>
                    <td>{number(Number(p.quantity))}</td>
                    <td>{number(stock.reserved)}</td>
                    <td>{number(stock.available)}</td>
                    <td>
                      <span
                        className={`badge ${stock.available <= 0 ? "red" : stock.available <= Number(p.minimum) ? "amber" : stock.status === "Достатъчна" ? "success" : ""}`}
                      >
                        {stock.status}
                      </span>
                    </td>
                    <td>{p.location}</td>
                    {admin && (
                      <td>
                        {price
                          ? `${number(Number(price.unit_price), 2)} ${price.currency}`
                          : "Не е въведена"}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!parts.length && <p className="muted">Няма съвпадащи части.</p>}
      </Panel>
      {editable && (
        <PartForm
          key={selected?.id ?? "new"}
          selected={selected}
          data={data}
          workspace={workspace}
          admin={admin}
          mutate={mutate}
        />
      )}
      {editable && (
        <div className="two-columns">
          <Panel title="Заприхождаване и изписване">
            <ActionForm
              label="Запиши складовото движение"
              onSubmit={async () => {
                if (!part) throw Error("Изберете част.");
                if (!quantity || Number(quantity) <= 0)
                  throw Error("Въведете положително количество.");
                await mutate("move_spare_part", {
                  p_part: part,
                  p_quantity: Number(quantity) * Number(direction),
                  p_reason: reason,
                  p_request: request,
                });
                setRequest(crypto.randomUUID());
                setQuantity("");
              }}
            >
              <Select
                label="Част за движение"
                value={part}
                onChange={setPart}
                options={data.parts.map((p) => ({ id: p.id, name: p.name }))}
                empty="Изберете част"
              />
              <Select
                label="Вид движение"
                value={direction}
                onChange={setDirection}
                options={[
                  { id: "1", name: "Заприхождаване" },
                  { id: "-1", name: "Изписване" },
                ]}
              />
              <Input
                label="Количество на движението"
                required
                type="number"
                value={quantity}
                onChange={setQuantity}
              />
              <Input
                label="Основание за движението"
                required
                value={reason}
                onChange={setReason}
              />
              <Note>
                Частите за завършен ремонт се изписват от задачата, за да се
                запазят себестойността и връзката с машината.
              </Note>
            </ActionForm>
          </Panel>
          <Panel title="Заявка за закупуване">
            <ActionForm
              label="Създай заявка без покупка"
              onSubmit={async () => {
                if (!purchasePart) throw Error("Изберете част.");
                await mutate("request_spare_purchase", {
                  p_part: purchasePart,
                  p_quantity: Number(purchaseQty),
                  p_date: arrival || null,
                  p_note: purchaseNote,
                });
                // Empty, so pressing again does not ask for the same part twice.
                setPurchasePart("");
                setPurchaseQty("");
                setArrival("");
                setPurchaseNote("");
              }}
            >
              <Select
                label="Част за поръчка"
                value={purchasePart}
                onChange={(id) => {
                  setPurchasePart(id);
                  const part = data.parts.find((p) => p.id === id);
                  setPurchaseQty(
                    part
                      ? String(stockState(part, data.reservations).order)
                      : "",
                  );
                }}
                options={data.parts.map((p) => ({ id: p.id, name: p.name }))}
                empty="Изберете част"
              />
              <Input
                label="Заявено количество"
                required
                type="number"
                value={purchaseQty}
                onChange={setPurchaseQty}
              />
              <Input
                label="Очаквана доставка"
                type="date"
                value={arrival}
                onChange={setArrival}
              />
              <Input
                label="Бележка по заявката"
                value={purchaseNote}
                onChange={setPurchaseNote}
              />
              <Note>
                Това е вътрешна заявка. Не се изпраща поръчка и не се извършва
                плащане.
              </Note>
            </ActionForm>
          </Panel>
        </div>
      )}
      <Panel title="Заявки и доставки">
        {data.purchases.map((p) => (
          <div className="am-record" key={p.id}>
            <strong>
              {data.parts.find((v) => v.id === p.part_id)?.name} · {p.quantity}{" "}
              бр.
            </strong>
            <small>
              {p.expected_at || "Няма дата"} · {purchaseStatuses[p.status]}
            </small>
            {admin && (
              <Select
                label={`Статус на заявка ${p.id.slice(0, 8)}`}
                value={p.status}
                onChange={async (status) => {
                  try {
                    await mutate("update_spare_purchase", {
                      p_id: p.id,
                      p_status: status,
                    });
                  } catch (e) {
                    window.alert((e as Error).message);
                  }
                }}
                options={options(purchaseStatuses)}
              />
            )}
          </div>
        ))}
        {!data.purchases.length && <p className="muted">Няма заявки.</p>}
      </Panel>
      <Panel title="История на складовите движения">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Дата</th>
                <th>Част</th>
                <th>Количество</th>
                <th>Основание</th>
              </tr>
            </thead>
            <tbody>
              {data.movements.map((m) => (
                <tr key={m.id}>
                  <td>{localDate(m.created_at)}</td>
                  <td>{data.parts.find((p) => p.id === m.part_id)?.name}</td>
                  <td>
                    {Number(m.quantity) > 0 ? "+" : ""}
                    {m.quantity}
                  </td>
                  <td>
                    {reasonName(m.reason)}
                    {m.job_id ? " · сервизна задача" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
function PartForm({
  selected,
  data,
  workspace,
  admin,
  mutate,
}: {
  selected?: Part;
  data: MaintenanceData;
  workspace: string;
  admin: boolean;
  mutate: Mutate;
}) {
  const price = data.prices.find((p) => p.part_id === selected?.id);
  const [draft, setDraft] = useState<Record<string, string>>({
      name: selected?.name ?? "",
      catalogue: selected?.catalogue ?? "",
      manufacturer: selected?.manufacturer ?? "",
      category: selected?.category ?? "",
      minimum: selected?.minimum?.toString() ?? "",
      supplier: selected?.supplier ?? "",
      contact: selected?.contact ?? "",
      lead_days: selected?.lead_days?.toString() ?? "",
      location: selected?.location ?? "",
      photo: selected?.photo ?? "",
    }),
    [compat, setCompat] = useState(selected?.compatible_assets ?? []),
    [value, setValue] = useState(price?.unit_price?.toString() ?? ""),
    [currency, setCurrency] = useState(price?.currency ?? "EUR"),
    [quoteUrl, setQuoteUrl] = useState(price?.quote_url ?? ""),
    [quoteDate, setQuoteDate] = useState(price?.quote_date ?? ""),
    [photoError, setPhotoError] = useState("");
  return (
    <Panel
      title={
        selected ? "Редакция на резервна част" : "Добавяне на резервна част"
      }
    >
      <ActionForm
        label="Запази резервната част"
        onSubmit={async () => {
          const partId = await mutate("save_spare_part", {
            p_workspace: workspace,
            p_id: selected?.id ?? null,
            p_data: {
              ...draft,
              minimum: num(draft.minimum),
              lead_days: num(draft.lead_days),
              compatible_assets: compat,
              photo: draft.photo || null,
            },
            p_price: admin ? num(value) : null,
            p_currency: admin && value !== "" ? currencyCode(currency) : "EUR",
          });
          if (admin && value !== "")
            await mutate("set_part_price_source", {
              p_part: partId,
              p_url: quoteUrl,
              p_date: quoteDate || null,
            });
        }}
      >
        <div className="am-fields">
          {[
            ["name", "Наименование на частта"],
            ["catalogue", "Каталожен номер"],
            ["manufacturer", "Производител на частта"],
            ["category", "Категория"],
            ["minimum", "Минимална наличност"],
            ["supplier", "Доставчик на частта"],
            ["contact", "Контакт с доставчика"],
            ["lead_days", "Срок за доставка дни"],
            ["location", "Място в склада"],
          ].map(([key, label]) => (
            <Input
              key={key}
              label={label}
              required={["name", "catalogue", "minimum"].includes(key)}
              type={["minimum", "lead_days"].includes(key) ? "number" : "text"}
              value={draft[key]}
              onChange={(v) => setDraft({ ...draft, [key]: v })}
            />
          ))}
          {admin && (
            <>
              <Input
                label="Единична цена"
                type="number"
                value={value}
                onChange={setValue}
              />
              <Input
                label="Валута на частта"
                value={currency}
                onChange={(v) => setCurrency(v.toUpperCase())}
                maxLength={3}
              />
              <Input
                label="Източник на цената за частта"
                value={quoteUrl}
                onChange={setQuoteUrl}
              />
              <Input
                label="Дата на цената за частта"
                type="date"
                value={quoteDate}
                onChange={setQuoteDate}
              />
              <a
                className="button subtle"
                href={`https://www.google.com/search?q=${encodeURIComponent(draft.manufacturer + " " + draft.catalogue + " price spare part")}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Провери оферти за частта
              </a>
            </>
          )}
        </div>
        <fieldset>
          <legend>Съвместими машини</legend>
          {data.assets.map((a) => (
            <label className="am-consent" key={a.id}>
              <input
                type="checkbox"
                checked={compat.includes(a.id)}
                onChange={(e) =>
                  setCompat(
                    e.target.checked
                      ? [...compat, a.id]
                      : compat.filter((id) => id !== a.id),
                  )
                }
              />
              {a.name}
              {a.model && ` · ${a.model}`}
            </label>
          ))}
        </fieldset>
        <label className="button subtle logo-upload">
          Снимка на частта
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              try {
                const file = e.target.files?.[0];
                // The same file can be picked again after an error.
                e.target.value = "";
                if (file) {
                  const photo = (await readLogo(file)).value;
                  setDraft((typed) => ({ ...typed, photo }));
                  setPhotoError("");
                }
              } catch (err) {
                setPhotoError((err as Error).message);
              }
            }}
          />
        </label>
        {draft.photo && (
          <img className="asset-photo" src={draft.photo} alt="Резервна част" />
        )}
        {photoError && <Note tone="error">{photoError}</Note>}
      </ActionForm>
    </Panel>
  );
}
