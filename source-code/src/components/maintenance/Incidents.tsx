import { useEffect, useState } from "react";
import { Panel, Note, number } from "../ui";
import { readLogo } from "../../domain/branding";
import {
  daysUntil,
  metrics,
  similarKnowledge,
  priorities,
  text,
  stockState,
  type Asset,
  type Incident,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import { supabase } from "../../lib/auth";
import { prefersReducedMotion } from "../../lib/motion";
import {
  ActionForm,
  Input,
  Select,
  options,
  localDate,
  dateInput,
} from "./shared";
/** The present minute, the way a date field takes it. */
const nowInput = () => dateInput(new Date().toISOString());
import type { Mutate } from "./AssetPassport";
export function Incidents({
  data,
  asset,
  editable,
  mutate,
  onCreateJob,
}: {
  data: MaintenanceData;
  asset: Asset | undefined;
  editable: boolean;
  mutate: Mutate;
  onCreateJob: (incident: Incident) => void;
}) {
  const [description, setDescription] = useState(""),
    [code, setCode] = useState(""),
    [symptoms, setSymptoms] = useState(""),
    [severity, setSeverity] = useState("medium"),
    [notes, setNotes] = useState(""),
    [date, setDate] = useState(nowInput),
    [photo, setPhoto] = useState(""),
    [photoError, setPhotoError] = useState(""),
    [selected, setSelected] = useState("");
  const incidents = data.incidents
    .filter((i) => !asset || i.asset_id === asset.id)
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const current = incidents.find((i) => i.id === selected) ?? incidents[0];
  const affected = data.assets.find((a) => a.id === current?.asset_id);
  // A notice names its breakdown in the address: it is chosen and shown once, when it is here.
  const [asked, setAsked] = useState("");
  const arrived = incidents.some((i) => i.id === asked);
  useEffect(() => {
    const read = () =>
      setAsked(
        new URLSearchParams(window.location.hash.split("?")[1]).get(
          "incident",
        ) ?? "",
      );
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  useEffect(() => {
    if (!arrived) return;
    setSelected(asked);
    setAsked("");
    const panel = document.getElementById("incident-review");
    panel?.scrollIntoView({
      behavior: prefersReducedMotion() ? "instant" : "smooth",
    });
    panel?.focus({ preventScroll: true });
  }, [arrived]);
  return (
    <>
      <Panel title="Регистриране на реална авария">
        <Note>
          Това е сервизен запис. Симулираните аварии от виртуалната фабрика не
          се добавят автоматично тук.
        </Note>
        {asset && !asset.active ? (
          <p className="muted">
            Машината е архивирана и не приема нови аварии. Върнете я в линията
            или изберете друга.
          </p>
        ) : asset ? (
          <ActionForm
            label="Регистрирай авария"
            onSubmit={async () => {
              const id = await mutate("register_asset_incident", {
                p_asset: asset.id,
                p_data: {
                  description,
                  code,
                  symptoms,
                  severity,
                  notes,
                  occurred_at: new Date(date).toISOString(),
                  photo: photo || null,
                },
              });
              setSelected(String(id));
              // Empty for the next one: an old photo or code must not go with it.
              setDescription("");
              setCode("");
              setSymptoms("");
              setSeverity("medium");
              setNotes("");
              setDate(nowInput());
              setPhoto("");
            }}
          >
            <div className="am-fields">
              <Input
                label="Дата и час на аварията"
                type="datetime-local"
                required
                value={date}
                onChange={setDate}
              />
              <Input
                label="Код за грешка"
                value={code}
                onChange={setCode}
                maxLength={100}
              />
              <Input
                label="Описание на аварията"
                required
                value={description}
                onChange={setDescription}
              />
              <Input
                label="Наблюдавани симптоми"
                value={symptoms}
                onChange={setSymptoms}
              />
              <Select
                label="Сериозност"
                value={severity}
                onChange={setSeverity}
                options={options(priorities)}
              />
              <Input
                label="Допълнителни бележки"
                value={notes}
                onChange={setNotes}
              />
            </div>
            <label className="button subtle logo-upload">
              Снимка от аварията
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  try {
                    const file = e.target.files?.[0];
                    // The same file can be picked again after an error.
                    e.target.value = "";
                    if (file) {
                      setPhoto((await readLogo(file)).value);
                      setPhotoError("");
                    }
                  } catch (err) {
                    setPhotoError((err as Error).message);
                  }
                }}
              />
            </label>
            {photo && <img className="asset-photo" src={photo} alt="Авария" />}
            {photoError && <Note tone="error">{photoError}</Note>}
          </ActionForm>
        ) : (
          <p className="muted">Изберете машина.</p>
        )}
      </Panel>
      <Panel id="incident-review" title="Диагностичен преглед">
        <Select
          label="Регистрирана авария"
          value={current?.id ?? ""}
          onChange={setSelected}
          options={incidents.map((i) => ({
            id: i.id,
            name: `${i.code || "Без код"} · ${i.description}`,
          }))}
          empty="Изберете авария"
        />
        {current && affected ? (
          <Diagnosis
            incident={current}
            asset={affected}
            data={data}
            editable={editable}
            onCreateJob={() => onCreateJob(current)}
          />
        ) : (
          <p className="muted">Няма регистрирана авария за анализ.</p>
        )}
      </Panel>
    </>
  );
}
function Diagnosis({
  incident,
  asset,
  data,
  editable,
  onCreateJob,
}: {
  incident: Incident;
  asset: Asset;
  data: MaintenanceData;
  editable: boolean;
  onCreateJob: () => void;
}) {
  const [documents, setDocuments] = useState<
      { id: string; title: string; pages: { page: number; text: string }[] }[]
    >([]),
    [docError, setDocError] = useState("");
  useEffect(() => {
    let active = true;
    if (!supabase) return;
    supabase
      .from("machine_manuals")
      .select("id,title,pages")
      .eq("workspace_id", asset.workspace_id)
      .eq("machine_id", asset.machine_id)
      .then(({ data, error }) => {
        if (active) {
          setDocuments(data ?? []);
          setDocError(error ? "Документните източници не се заредиха." : "");
        }
      });
    return () => {
      active = false;
    };
  }, [asset.id]);
  const similar = similarKnowledge(asset, incident, data.knowledge);
  const warranty = daysUntil(text(asset.data, "warrantyEnd"));
  const terms = [
    incident.code,
    ...incident.symptoms.split(/\s+/).filter((w) => w.length > 4),
  ].filter(Boolean);
  const excerpts = documents
    .flatMap((d) =>
      (d.pages ?? [])
        .filter((p) =>
          terms.some((term) =>
            p.text.toLowerCase().includes(term.toLowerCase()),
          ),
        )
        .slice(0, 3)
        .map((p) => ({
          document: d,
          title: d.title,
          page: p.page,
          text: p.text.slice(
            Math.max(
              0,
              p.text
                .toLowerCase()
                .indexOf(
                  terms
                    .find((t) =>
                      p.text.toLowerCase().includes(t.toLowerCase()),
                    )!
                    .toLowerCase(),
                ) - 60,
            ),
            Math.max(
              0,
              p.text
                .toLowerCase()
                .indexOf(
                  terms
                    .find((t) =>
                      p.text.toLowerCase().includes(t.toLowerCase()),
                    )!
                    .toLowerCase(),
                ) - 60,
            ) + 450,
          ),
        })),
    )
    .slice(0, 6);
  const previous = data.jobs.filter(
    (j) =>
      j.asset_id === asset.id &&
      j.status === "completed" &&
      j.duration_hours !== null &&
      j.incident_id &&
      data.incidents.some(
        (i) =>
          i.id === j.incident_id && i.code === incident.code && incident.code,
      ),
  );
  const durations = previous
    .map((j) => Number(j.duration_hours))
    .sort((a, b) => a - b);
  const median =
    durations.length >= 3
      ? durations.length % 2
        ? durations[Math.floor(durations.length / 2)]
        : (durations[durations.length / 2 - 1] +
            durations[durations.length / 2]) /
          2
      : null;
  return (
    <>
      <div className="am-record">
        <strong>
          {asset.name}
          {(asset.manufacturer || asset.model) &&
            ` · ${`${asset.manufacturer} ${asset.model}`.trim()}`}
        </strong>
        <p>{incident.description}</p>
        <small>
          {localDate(incident.occurred_at)} · код{" "}
          {incident.code || "не е въведен"} · приоритет{" "}
          {priorities[incident.severity]}
        </small>
        {incident.photo && (
          <img
            className="asset-photo"
            src={incident.photo}
            alt="Снимка от регистрираната авария"
          />
        )}
      </div>
      <Note tone="warning">
        Прегледът показва източници и сходни случаи, не автоматична техническа
        присъда. Проверка и решение от квалифициран техник са задължителни. Не
        се дават инструкции за работа по необезопасено оборудване или
        заобикаляне на защити.
      </Note>
      <p>
        Гаранция:{" "}
        {warranty === null
          ? "не е въведен срок"
          : warranty >= 0
            ? `${warranty} оставащи дни — проверете възможността за гаранционен ремонт`
            : "въведеният срок е изтекъл"}
        .
      </p>
      <h3>Възможни причини от сходни записи</h3>
      {similar.length ? (
        similar.map(({ record: k }) => (
          <div className="am-record" key={k.id}>
            <span className={`badge ${k.confirmed ? "success" : "amber"}`}>
              {k.confirmed
                ? "Потвърден от служител случай"
                : "Непроверено предложение"}
            </span>
            <p>Установена причина в предишния случай: {k.cause}</p>
            <p>Предишно решение: {k.solution}</p>
            <small>
              Източник: база знания
              {data.jobs
                .filter((j) => j.id === k.job_id)
                .map((j) => (
                  <span key={j.id}> · Задача #{j.number}</span>
                ))}
            </small>
            {data.movements
              .filter((m) => m.job_id === k.job_id && Number(m.quantity) < 0)
              .map((m) => {
                const p = data.parts.find((p) => p.id === m.part_id);
                return p ? (
                  <p className="micro" key={m.id}>
                    Използвана в предишния случай част: {p.name} · свободни{" "}
                    {stockState(p, data.reservations).available}. Проверете
                    приложимостта към настоящия ремонт.
                  </p>
                ) : null;
              })}
          </div>
        ))
      ) : (
        <p className="muted">
          Недостатъчно информация за обоснована причина. Няма съвпадение по
          точен модел, код или симптоми в базата знания.
        </p>
      )}
      <h3>Технически документи</h3>
      {docError && <Note tone="warning">{docError}</Note>}
      {excerpts.length ? (
        excerpts.map((e, i) => (
          <blockquote key={`${e.document.id}-${i}`}>
            <p>{e.text}</p>
            <small>
              Източник: {e.title}, стр. {e.page}. Съвпадение по текст;
              приложимостта не е потвърдена автоматично.
            </small>
          </blockquote>
        ))
      ) : (
        <p className="muted">
          Няма извлечен текст със съвпадащ код/симптом. Сканирани или
          неиндексирани PDF не са анализирани. Отворете документа от паспорта.
        </p>
      )}
      <h3>Препоръчителна диагностична проверка</h3>
      <p className="muted">
        Съпоставете модела и кода с документацията, проверете източника и
        единиците на измерванията и предайте случая на отговорен квалифициран
        техник. Системата не предписва разглобяване или намеса по оборудването.
      </p>
      <h3>Съвместими части по въведената база</h3>
      {data.parts
        .filter((p) => p.compatible_assets.includes(asset.id))
        .map((p) => (
          <p className="micro" key={p.id}>
            {p.name} · {p.catalogue} · свободни{" "}
            {stockState(p, data.reservations).available}. Съвместимостта не
            доказва необходимост от смяна.
          </p>
        ))}
      <h3>Налични измервания</h3>
      {data.observations
        .filter((o) => o.asset_id === asset.id)
        .sort((a, b) => b.measured_at.localeCompare(a.measured_at))
        .slice(0, 5)
        .map((o) => (
          <p className="micro" key={o.id}>
            {metrics[o.metric]}: {o.value} {o.unit} · {localDate(o.measured_at)} ·{" "}
            {o.source}
          </p>
        ))}
      <p>
        Продължителност:{" "}
        {median === null
          ? "няма достатъчно еднакви потвърдени ремонти за оценка"
          : `наблюдавана медиана ${number(median, 1)} ч. от ${durations.length} приключени ремонта със същия код. Това не е обещан срок.`}
      </p>
      <p className="muted">
        Влияние върху линията: при серийна топология спирането може да доведе до
        изчакване надолу и блокиране нагоре по потока. Точна загуба не се
        изчислява без текущ поток и буфери; проверете отделен симулационен
        сценарий.
      </p>
      {editable && (
        <button className="button primary" onClick={onCreateJob}>
          Създай сервизна задача от аварията
        </button>
      )}
    </>
  );
}
