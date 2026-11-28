import { ManufacturerReference } from "../ManufacturerReference";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Panel, Note, number } from "../ui";
import { MachineManuals } from "../MachineManuals";
import { MachineResources } from "../MachineResources";
import { readLogo } from "../../domain/branding";
import {
  assessCondition,
  daysUntil,
  text,
  type Asset,
  type AssetData,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import { ActionForm, Input, num, localDate } from "./shared";
export type Mutate = (
  name: string,
  data: Record<string, unknown>,
) => Promise<unknown>;
const fields: [string, string, string][] = [
  ["serial", "Сериен номер", "text"],
  ["year", "Година на производство", "number"],
  ["purchaseDate", "Дата на закупуване", "date"],
  ["commissionDate", "Въвеждане в експлоатация", "date"],
  ["warrantyEnd", "Гаранция до", "date"],
  ["warrantyTerms", "Гаранционни условия", "text"],
  ["supplier", "Доставчик", "text"],
  ["serviceContact", "Сервизен контакт", "text"],
  ["specifications", "Технически характеристики", "text"],
  ["capacity", "Производствен капацитет бр./мин.", "number"],
  ["powerKw", "Мощност kW", "number"],
  ["energyKwh", "Измерена енергия kWh", "number"],
  ["hours", "Натрупани работни часове", "number"],
  ["condition", "Описано техническо състояние", "text"],
  ["lastServiceDate", "Последна профилактика", "date"],
  ["lastServiceHours", "Часове при последната профилактика", "number"],
  ["nextService", "Следваща профилактика", "date"],
  ["serviceDays", "Сервизен интервал дни", "number"],
  ["serviceHours", "Сервизен интервал часове", "number"],
  ["temperatureLimit", "Праг температура °C", "number"],
  ["vibrationLimit", "Праг вибрации mm/s", "number"],
  ["measurementNotes", "Източник на праговете и интервалите", "text"],
];
export function AssetPassport({
  asset,
  data,
  editable,
  admin,
  mutate,
}: {
  asset: Asset;
  data: MaintenanceData;
  editable: boolean;
  admin: boolean;
  mutate: Mutate;
}) {
  const [draft, setDraft] = useState<AssetData>(asset.data),
    [qr, setQr] = useState(""),
    [photoError, setPhotoError] = useState("");
  useEffect(() => setDraft(asset.data), [asset]);
  const url = `${window.location.origin}${window.location.pathname}#maintenance?workspace=${asset.workspace_id}&asset=${asset.id}`;
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, {
      width: 180,
      margin: 2,
      errorCorrectionLevel: "M",
    }).then((image) => {
      if (live) setQr(image);
    });
    return () => {
      live = false;
    };
  }, [url]);
  const condition = assessCondition(asset, data.observations);
  const warranty = daysUntil(text(asset.data, "warrantyEnd"));
  const jobs = data.jobs.filter((j) => j.asset_id === asset.id);
  return (
    <>
      <Panel title={`Паспорт · ${asset.name}`}>
        <div className="passport-identity">
          <div>
            <span className="badge">
              {asset.active ? "Активна станция" : "Архивирана станция"}
            </span>
            <h3>
              {asset.manufacturer || "Базово оборудване"} {asset.model}
            </h3>
            <p className="muted">
              UUID: {asset.id}
              <br />
              Идентификатор в линията: {asset.machine_id}
            </p>
            <span className={`asset-condition risk-${condition.risk}`}>
              {condition.label}
            </span>
            <p className="micro muted">
              Гаранция:{" "}
              {warranty === null
                ? "няма въведен срок"
                : warranty < 0
                  ? "изтекла"
                  : `${warranty} дни остават`}
            </p>
          </div>
          {qr && (
            <div className="asset-qr">
              <img src={qr} alt={`QR паспорт ${asset.name}`} />
              <a href={url}>Отвори защитения паспорт</a>
              <small>
                QR не дава права за достъп. На localhost телефонът няма да
                отвори този адрес.
              </small>
            </div>
          )}
        </div>
        {condition.reasons.map((r) => (
          <p className="micro muted" key={r}>
            {r}
          </p>
        ))}
        <Note>
          Статусът е оценка по въведени правила и измервания. Не е доказана
          прогноза за бъдеща авария.
        </Note>
      </Panel>
      <Panel title="Технически данни">
        {editable ? (
          <ActionForm
            onSubmit={async () => {
              await mutate("save_asset_passport", {
                p_asset: asset.id,
                p_data: draft,
                p_revision: asset.revision,
                p_finance: false,
              });
            }}
          >
            <div className="am-fields">
              {fields.map(([key, label, type]) => (
                <Input
                  key={key}
                  label={label}
                  type={type}
                  value={draft[key] == null ? "" : String(draft[key])}
                  onChange={(value) =>
                    setDraft({
                      ...draft,
                      [key]: type === "number" ? num(value) : value || null,
                    })
                  }
                />
              ))}
              {admin &&
                [
                  [
                    "warningDays",
                    "Предупреждения за профилактика дни",
                    "30,14,7,1",
                  ],
                  [
                    "warrantyWarningDays",
                    "Предупреждения за гаранция дни",
                    "90,60,30,7",
                  ],
                ].map(([key, label, placeholder]) => (
                  <Input
                    key={key}
                    label={label}
                    value={
                      Array.isArray(draft[key])
                        ? (draft[key] as number[]).join(",")
                        : placeholder
                    }
                    onChange={(value) =>
                      setDraft({
                        ...draft,
                        [key]: value.split(",").map((v) => Number(v.trim())),
                      })
                    }
                  />
                ))}
            </div>
            {typeof draft.photo === "string" && (
              <img className="asset-photo" src={draft.photo} alt={asset.name} />
            )}
            <label className="button subtle logo-upload">
              Снимка на машината
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const result = await readLogo(file);
                    setDraft({ ...draft, photo: result.value });
                    setPhotoError("");
                  } catch (err) {
                    setPhotoError((err as Error).message);
                  }
                }}
              />
            </label>
            {photoError && <Note tone="error">{photoError}</Note>}
          </ActionForm>
        ) : (
          <dl className="passport-values">
            {fields.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {asset.data[key] == null
                    ? "Не е въведено"
                    : String(asset.data[key])}
                </dd>
              </div>
            ))}
            {typeof asset.data.photo === "string" && (
              <img
                className="asset-photo"
                src={asset.data.photo}
                alt={asset.name}
              />
            )}
          </dl>
        )}
      </Panel>
      <Panel title="Техническа документация">
        <ManufacturerReference
          manufacturer={asset.manufacturer}
          model={asset.model}
        />
        <MachineResources
          manufacturer={asset.manufacturer}
          model={asset.model}
        />
        <MachineManuals
          workspace={asset.workspace_id}
          machine={asset.machine_id}
          editable={editable && asset.active}
          manufacturer={asset.manufacturer}
          model={asset.model}
        />
      </Panel>
      <div className="two-columns">
        <Panel title="История на повреди">
          {data.incidents
            .filter((i) => i.asset_id === asset.id)
            .map((i) => (
              <div className="am-record" key={i.id}>
                <strong>
                  {i.code} · {i.description}
                </strong>
                <small>
                  {localDate(i.occurred_at)} · {i.symptoms}
                </small>
              </div>
            ))}
          {!data.incidents.some((i) => i.asset_id === asset.id) && (
            <p className="muted">Няма регистрирани реални повреди.</p>
          )}
        </Panel>
        <Panel title="История на ремонти и сменени части">
          {jobs
            .filter((j) => j.status === "completed")
            .map((j) => (
              <div className="am-record" key={j.id}>
                <strong>
                  #{j.number} · {j.title}
                </strong>
                <p>
                  {j.final_cause} → {j.solution}
                </p>
                <small>
                  {localDate(j.completed_at)} · {number(j.duration_hours)} ч.
                </small>
                {data.movements
                  .filter((m) => m.job_id === j.id)
                  .map((m) => (
                    <small key={m.id}>
                      {data.parts.find((p) => p.id === m.part_id)?.name} ·{" "}
                      {Math.abs(Number(m.quantity))} бр.
                    </small>
                  ))}
              </div>
            ))}
          {!jobs.some((j) => j.status === "completed") && (
            <p className="muted">Няма завършени ремонти.</p>
          )}
        </Panel>
      </div>
      {admin && (
        <Note>
          Покупната цена и общите разходи са във финансовия раздел на сервизния
          модул. Те са отделени от техническия паспорт, за да не се разкриват на
          други роли.
        </Note>
      )}
    </>
  );
}
