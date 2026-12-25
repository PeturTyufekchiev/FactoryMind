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
  serviceDueDate,
  text,
  type Asset,
  type AssetData,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import { Collapsible } from "../ManualEntry";
import { uiLocale } from "../../i18n/translate";
import { ActionForm, Input, num, localDate, localDay, useTyped } from "./shared";
export type Mutate = (
  name: string,
  data: Record<string, unknown>,
) => Promise<unknown>;
type PassportField = [key: string, label: string, type: string];
const groups: {
  title: string;
  hint: string;
  fields: PassportField[];
  /** Days before the date when the notices come; only an administrator sets them. */
  warning?: [key: string, label: string, usual: string];
}[] = [
  {
    title: "Машината",
    hint: "Сериен номер, година, капацитет и мощност.",
    fields: [
      ["serial", "Сериен номер", "text"],
      ["year", "Година на производство", "number"],
      ["specifications", "Технически характеристики", "text"],
      ["capacity", "Производствен капацитет бр./мин.", "number"],
      ["powerKw", "Мощност kW", "number"],
      ["energyKwh", "Измерена енергия kWh", "number"],
    ],
  },
  {
    title: "Покупка и гаранция",
    hint: "Дати, условия и на кого да се обадите.",
    fields: [
      ["purchaseDate", "Дата на закупуване", "date"],
      ["commissionDate", "Въвеждане в експлоатация", "date"],
      ["warrantyEnd", "Гаранция до", "date"],
      ["warrantyTerms", "Гаранционни условия", "text"],
      ["supplier", "Доставчик", "text"],
      ["serviceContact", "Сервизен контакт", "text"],
    ],
    warning: ["warrantyWarningDays", "Предупреждения за гаранция дни", "90,60,30,7"],
  },
  {
    title: "Профилактика",
    hint: "Кога е минала последната и кога идва следващата.",
    fields: [
      ["lastServiceDate", "Последна профилактика", "date"],
      ["nextService", "Следваща профилактика", "date"],
      ["serviceDays", "Сервизен интервал дни", "number"],
      ["hours", "Натрупани работни часове", "number"],
      ["lastServiceHours", "Часове при последната профилактика", "number"],
      ["serviceHours", "Сервизен интервал часове", "number"],
    ],
    warning: ["warningDays", "Предупреждения за профилактика дни", "30,14,7,1"],
  },
  {
    title: "Състояние и прагове",
    hint: "При какви стойности машината иска проверка.",
    fields: [
      ["condition", "Описано техническо състояние", "text"],
      ["temperatureLimit", "Праг температура °C", "number"],
      ["vibrationLimit", "Праг вибрации mm/s", "number"],
      ["measurementNotes", "Източник на праговете и интервалите", "text"],
    ],
  },
];
const day = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(uiLocale(), { dateStyle: "medium" });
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
  const { typed, type, drop } = useTyped<AssetData[string]>(),
    warnings = useTyped<string>(),
    days = warnings.typed,
    draft: AssetData = { ...asset.data, ...typed };
  const [qr, setQr] = useState({ url: "", image: "" }),
    [photoError, setPhotoError] = useState("");
  /** The days of the warnings are read when saving: while typed they are not numbers yet. */
  const typedDays = () =>
    Object.fromEntries(
      Object.entries(days).map(([key, value]) => {
        const list = value.split(",").filter((v) => v.trim()).map(Number);
        if (list.some((d) => !Number.isInteger(d) || d < 0 || d > 9999))
          throw Error(
            "Дните за предупреждение са цели числа, разделени със запетая, например 30,14,7,1.",
          );
        return [key, list];
      }),
    );
  const url = `${window.location.origin}${window.location.pathname}#maintenance?workspace=${asset.workspace_id}&asset=${asset.id}`;
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, {
      width: 180,
      margin: 2,
      errorCorrectionLevel: "M",
    }).then((image) => {
      if (live) setQr({ url, image });
    });
    return () => {
      live = false;
    };
  }, [url]);
  const condition = assessCondition(asset, data.observations),
    warranty = daysUntil(text(asset.data, "warrantyEnd")),
    due = serviceDueDate(asset),
    done = data.jobs
      .filter((j) => j.asset_id === asset.id && j.status === "completed")
      .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "")),
    repaired = done.find((j) => j.type === "repair")?.completed_at,
    hours = asset.data.hours,
    known = groups
      .flatMap((g) => g.fields)
      .filter(([key]) => asset.data[key] != null && asset.data[key] !== "");
  return (
    <>
      <Panel title={`Паспорт · ${asset.name}`} id="asset-passport">
        <div className="passport-identity">
          {typeof asset.data.photo === "string" && (
            <img className="asset-photo" src={asset.data.photo} alt={asset.name} />
          )}
          <div>
            <h3>
              {asset.manufacturer || "Базова машина"} {asset.model}
            </h3>
            {!asset.active && <span className="badge">Архивирана станция</span>}
            <span className={`asset-condition risk-${condition.risk}`}>
              {condition.label}
            </span>
            {condition.reasons.map((r) => (
              <p key={r}>{r}</p>
            ))}
            <dl className="passport-facts">
              <div>
                <dt>Гаранция</dt>
                <dd className={warranty === null ? "none" : undefined}>
                  {warranty === null
                    ? "няма въведен срок"
                    : warranty < 0
                      ? "изтекла"
                      : `${warranty} дни остават`}
                </dd>
              </div>
              <div>
                <dt>Следваща профилактика</dt>
                <dd className={due ? undefined : "none"}>
                  {due ? day(due) : "няма въведен срок"}
                </dd>
              </div>
              <div>
                <dt>Работни часове</dt>
                <dd className={typeof hours === "number" ? undefined : "none"}>
                  {typeof hours === "number" ? number(hours) : "не са въведени"}
                </dd>
              </div>
              <div>
                <dt>Последен ремонт</dt>
                <dd className={repaired ? undefined : "none"}>
                  {repaired ? day(localDay(repaired)) : "няма"}
                </dd>
              </div>
            </dl>
          </div>
          <div className="asset-qr">
            {/* Its place is kept: arriving late, the code would push the page under the finger. */}
            {qr.url === url ? (
              <img src={qr.image} alt={`QR паспорт ${asset.name}`} />
            ) : (
              <span aria-hidden="true" />
            )}
            <a href={url}>Отвори защитения паспорт</a>
            <small>
              Отваря се само от хора с достъп до фирмата.
              {location.hostname === "localhost" &&
                " На localhost телефонът няма да отвори този адрес."}
            </small>
          </div>
        </div>
        <p className="micro muted passport-foot">
          Статусът е оценка по въведени правила и измервания. Не е доказана
          прогноза за бъдеща авария. <span>Номер на паспорта: {asset.id}</span>
        </p>
      </Panel>
      <Panel title="Технически данни">
        {editable ? (
          <ActionForm
            onSubmit={async () => {
              await mutate("save_asset_passport", {
                p_asset: asset.id,
                p_data: { ...draft, ...typedDays() },
                p_revision: asset.revision,
                p_finance: false,
              });
              drop(typed);
              warnings.drop(days);
            }}
          >
            {groups.map(({ title, hint, fields, warning }) => (
              <Collapsible
                key={title}
                title={title}
                hint={hint}
                count={`${fields.filter(([key]) => draft[key] != null).length} от ${fields.length}`}
              >
                <div className="am-fields">
                  {fields.map(([key, label, kind]) => (
                    <Input
                      key={key}
                      label={label}
                      type={kind}
                      value={draft[key] == null ? "" : String(draft[key])}
                      onChange={(value) =>
                        type({
                          [key]: kind === "number" ? num(value) : value || null,
                        })
                      }
                    />
                  ))}
                  {admin && warning && (
                    <Input
                      label={warning[1]}
                      value={
                        days[warning[0]] ??
                        (Array.isArray(draft[warning[0]])
                          ? (draft[warning[0]] as number[]).join(",")
                          : warning[2])
                      }
                      onChange={(value) => warnings.type({ [warning[0]]: value })}
                    />
                  )}
                </div>
              </Collapsible>
            ))}
            {typeof draft.photo === "string" && draft.photo !== asset.data.photo && (
              <img className="asset-photo" src={draft.photo} alt={asset.name} />
            )}
            <label className="button subtle logo-upload">
              Снимка на машината
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  // The same file can be picked again after an error.
                  e.target.value = "";
                  if (!file) return;
                  try {
                    const result = await readLogo(file);
                    type({ photo: result.value });
                    setPhotoError("");
                  } catch (err) {
                    setPhotoError((err as Error).message);
                  }
                }}
              />
            </label>
            {photoError && (
              <div role="alert">
                <Note tone="error">{photoError}</Note>
              </div>
            )}
          </ActionForm>
        ) : known.length ? (
          <dl className="passport-values">
            {known.map(([key, label, kind]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {kind === "date"
                    ? day(String(asset.data[key]))
                    : kind === "number" && key !== "year"
                      ? number(Number(asset.data[key]), 2)
                      : String(asset.data[key])}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="muted">
            Още няма технически данни. Въвежда ги администратор или редактор.
          </p>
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
                  {i.code && `${i.code} · `}
                  {i.description}
                </strong>
                <small>
                  {localDate(i.occurred_at)}
                  {i.symptoms && ` · ${i.symptoms}`}
                </small>
              </div>
            ))}
          {!data.incidents.some((i) => i.asset_id === asset.id) && (
            <p className="muted">Няма регистрирани реални повреди.</p>
          )}
        </Panel>
        <Panel title="История на ремонти и сменени части">
          {done.map((j) => (
            <div className="am-record" key={j.id}>
              <strong>
                #{j.number} · {j.title}
              </strong>
              <p>{[j.final_cause, j.solution].filter(Boolean).join(" → ")}</p>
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
          {!done.length && <p className="muted">Няма завършени ремонти.</p>}
        </Panel>
      </div>
      {admin && (
        <p className="micro muted">
          Покупната цена и разходите са в „Разходи и подмяна“. Виждат ги само
          администраторите.
        </p>
      )}
    </>
  );
}
