import { confirmTranslated } from "../i18n/translate";
import {
  Fragment,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import type { Business } from "../lib/businesses";
import {
  fileSlots,
  parseBusinessFiles,
  validateBusinessProfileData,
  type BusinessFiles,
  type FileSlot,
} from "../domain/onboarding";
import {
  archiveDataset,
  datasetVersions,
  type DatasetVersion,
} from "../lib/dataset-versions";
import { Panel, Note, DownloadButton } from "./ui";
import { ChevronDown, PenLine, Trash2, UploadCloud } from "lucide-react";
import {
  draftLabel,
  readDrafts,
  removeDraft,
  saveDraft,
  type ShiftDraft,
} from "../lib/shift-drafts";
import { Collapsible, PeriodEntry } from "./ManualEntry";
import {
  emptyShift,
  newPeriods,
  periodFiles,
  shiftsAlreadyOn,
  nameOf,
  savedShifts,
  stopsOn,
  type ManualPeriods,
} from "../domain/manual-entry";
import type { FactoryProfile } from "../domain/factories";
export function DatasetActivation({
  business,
  owner,
  preview,
  onActivate,
}: {
  business?: Business;
  owner?: string;
  preview: { name: string; kind: "oee" | "downtime"; text: string } | null;
  onActivate?: (
    files: BusinessFiles,
    source: FactoryProfile["source"],
  ) => Promise<void>;
}) {
  const [slot, setSlot] = useState<FileSlot>("beforeOee"),
    [versions, setVersions] = useState<DatasetVersion[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [entry, setEntry] = useState<"manual" | "file">("manual"),
    [periods, setPeriods] = useState<ManualPeriods>(newPeriods),
    [showAll, setShowAll] = useState(false),
    [drafts, setDrafts] = useState<ShiftDraft[]>([]),
    [draftId, setDraftId] = useState<string | null>(null),
    [formKey, setFormKey] = useState(0);
  useEffect(() => {
    setDrafts(owner && business ? readDrafts(owner, business.id) : []);
    setDraftId(null);
  }, [owner, business?.id]);
  function keepDraft() {
    if (!owner || !business) return;
    setError("");
    try {
      const d = saveDraft(owner, business.id, periods, draftId ?? undefined);
      setDraftId(d.id);
      setDrafts(readDrafts(owner, business.id));
      setMessage(
        "Смяната е запазена като незавършена. Заредете я по-късно, за да я довършите.",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    setVersions([]);
    if (business && owner)
      datasetVersions(owner, business.id)
        .then(setVersions)
        .catch((e) => setError(e.message));
  }, [business?.id, owner]);
  useEffect(() => {
    if (preview)
      setSlot(preview.kind === "oee" ? "beforeOee" : "beforeDowntime");
  }, [preview?.kind]);
  const [selection, setSelection] = useState<Partial<Record<FileSlot, File>>>(
    {},
  );
  useEffect(() => {
    setSelection({});
    setError("");
    setMessage("");
  }, [business?.id]);
  function selectFile(slot: FileSlot, event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setSelection((previous) => ({ ...previous, [slot]: file }));
  }
  async function activateSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (
      busy ||
      !confirmTranslated(
        "Да активирам този набор за всички потребители на избраната фирма?",
      )
    )
      return;
    await guarded(async () => {
      const selected = fileSlots.flatMap(({ key }) =>
        selection[key] ? [[key, selection[key]!] as const] : [],
      );
      if (selected.reduce((sum, [, file]) => sum + file.size, 0) > 15000000)
        throw Error("Общият размер на CSV файловете трябва да е до 15 MB.");
      const files = Object.fromEntries(
        await Promise.all(
          selected.map(async ([key, file]) => [
            key,
            { name: file.name, text: await file.text() },
          ]),
        ),
      ) as BusinessFiles;
      await apply(
        files,
        {
          kind: "user",
          label: "Потребителски активиран набор",
          attribution: "Предоставен от фирмения администратор.",
          license: "User provided — verify rights",
        },
        "CSV набор",
      );
      form.reset();
      setSelection({});
    });
  }
  async function addTyped() {
    if (
      busy ||
      !confirmTranslated(
        "Да добавя въведените смени към данните на фирмата?",
      )
    )
      return;
    await guarded(async () => {
      const current = await currentFiles();
      const dates = [...periods.before.shifts, ...periods.after.shifts]
        .filter((s) => s.total !== null)
        .map((s) => s.date);
      const taken = [
        ...shiftsAlreadyOn(current.beforeOee?.text, dates),
        ...shiftsAlreadyOn(current.afterOee?.text, dates),
      ];
      if (
        taken.length &&
        !confirmTranslated(
          `За ${taken.map(([d, n]) => `${d} (${n})`).join(", ")} вече има смени. Да добавя новите като допълнителни смени за тези дни?`,
        )
      )
        return;
      const { files, added: count, skipped } = periodFiles(periods, current);
      if (!count) {
        setMessage(
          "Тези смени вече са записани без промяна. Нищо не е добавено.",
        );
        return;
      }
      const names = [...periods.before.shifts, ...periods.after.shifts]
        .filter((s) => s.total !== null)
        .map((s) => `${s.date.split("-").reverse().join(".")}${nameOf(s) ? ` ${nameOf(s)}` : ""}`);
      await apply(
        files,
        {
          kind: "user",
          label: "Потребителски активиран набор",
          attribution:
            "Смени, въведени ръчно от фирмения администратор; произходът изисква проверка.",
          license: "User provided — verify rights",
        },
        names.length <= 3
          ? `Смени: ${names.join(", ")}`
          : `Смени: ${names.slice(0, 2).join(", ")} и още ${names.length - 2}`,
      );
      if (draftId && owner && business) {
        removeDraft(owner, business.id, draftId);
        setDrafts(readDrafts(owner, business.id));
        setDraftId(null);
      }
      setPeriods({
        before: {
          shifts: [emptyShift(periods.before.shifts.at(-1))],
          stops: [],
        },
        after: { shifts: [emptyShift(periods.after.shifts.at(-1))], stops: [] },
      });
      setMessage(
        `Добавени смени: ${count}.${skipped ? ` Пропуснати като вече записани: ${skipped}.` : ""}`,
      );
    });
  }
  async function currentFiles() {
    if (!business) throw Error("Изберете фирмена фабрика.");
    if (Object.keys(business.files).length)
      return structuredClone(business.files);
    if (business.profile.id.startsWith("firm-")) return {};
    const profile = business.profile;
    const values = await Promise.all(
      fileSlots.map(async (s) => {
        const path =
          profile.datasets[s.key.startsWith("before") ? "before" : "after"][
            s.kind
          ];
        const response = await fetch(path);
        if (!response.ok)
          throw Error("Изходният набор не се зареди; активирането е спряно.");
        return [
          s.key,
          { name: path.split("/").pop()!, text: await response.text() },
        ] as const;
      }),
    );
    return Object.fromEntries(values) as BusinessFiles;
  }
  async function apply(
    files: BusinessFiles,
    source: FactoryProfile["source"],
    name: string,
  ) {
    if (!business || !owner || !onActivate) return;
    const parsed = parseBusinessFiles(files);
    validateBusinessProfileData(business.profile, parsed);
    const rows = [
      ...parsed.before.shifts.data,
      ...parsed.before.stops.data,
      ...parsed.after.shifts.data,
      ...parsed.after.stops.data,
    ];
    if (rows.length && rows.every((row) => row.provenance === "synthetic"))
      source = {
        kind: "synthetic",
        label: "Синтетичен потребителски набор",
        attribution:
          "Генерирани демонстрационни записи, не реални производствени измервания.",
        license: source.license,
      };
    if (new TextEncoder().encode(JSON.stringify(files)).length > 15000000)
      throw Error("Общият размер надвишава 15 MB.");
    const previous = await currentFiles();
    const already = versions.some(
      (v) => JSON.stringify(v.files) === JSON.stringify(previous),
    );
    if (Object.keys(previous).length && !already)
      await archiveDataset({
        owner,
        workspace: business.id,
        name: "Предишен активен набор",
        files: previous,
        source: business.profile.source,
      });
    await archiveDataset({
      owner,
      workspace: business.id,
      name,
      files,
      source,
    });
    await onActivate(files, source);
    setVersions(await datasetVersions(owner, business.id));
    setMessage(
      "Наборът е активен за фирмата. Предишната версия е архивирана в този браузър.",
    );
  }
  async function guarded(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (business?.role !== "administrator" || !owner || !onActivate) return null;
  return (
    <Panel title="Активни данни и версии">
      <Note>
        Активирането променя общите графики на тази фирма. CSV оригиналите
        остават непроменени. Възстановимите версии тук са само в този браузър и
        профил; изтегляйте архив преди смяна на устройство. Сървърният архив на
        отделни импорти е показан по-долу.
      </Note>
      <div className="entry-choice" role="group" aria-label="Начин на добавяне">
        <button
          type="button"
          className={entry === "manual" ? "selected" : ""}
          aria-pressed={entry === "manual"}
          onClick={() => setEntry("manual")}
        >
          <PenLine size={20} />
          <strong>Добави смени тук</strong>
          <small>Попълни полетата на място. Без файлове.</small>
          <span className="badge">Препоръчано</span>
        </button>
        <button
          type="button"
          className={entry === "file" ? "selected" : ""}
          aria-pressed={entry === "file"}
          onClick={() => setEntry("file")}
        >
          <UploadCloud size={20} />
          <strong>Качи CSV набор</strong>
          <small>Замества целия набор с нови файлове.</small>
        </button>
      </div>
      {entry === "manual" ? (
        <div className="dataset-manual">
          <p className="muted">
            Новите смени се добавят към сегашните. Старите остават непроменени,
            а предишната версия се архивира.
          </p>
          {drafts.length > 0 && (
            <Collapsible
              title="Незавършени смени"
              count={drafts.length}
              hint="Смени, които още текат или не са попълнени докрай. Заредете, довършете и добавете."
            >
              <ul className="draft-list">
                {drafts.map((d) => (
                  <li key={d.id} className={d.id === draftId ? "current" : ""}>
                    <span>
                      <strong>{draftLabel(d)}</strong>
                      <small>
                        Запазена {new Date(d.saved).toLocaleString("bg-BG")}
                      </small>
                    </span>
                    <button
                      type="button"
                      className="button subtle"
                      onClick={() => {
                        setPeriods(structuredClone(d.periods));
                        setDraftId(d.id);
                        setFormKey((k) => k + 1);
                        setMessage(
                          "Незавършената смяна е заредена. Довършете я и я добавете.",
                        );
                      }}
                    >
                      {d.id === draftId ? "Заредена" : "Зареди"}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Изтрий незавършената смяна ${draftLabel(d)}`}
                      onClick={() => {
                        if (
                          !confirmTranslated(
                            "Да изтрия ли тази незавършена смяна? Не може да се възстанови.",
                          )
                        )
                          return;
                        removeDraft(owner, business.id, d.id);
                        setDrafts(readDrafts(owner, business.id));
                        if (d.id === draftId) setDraftId(null);
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </Collapsible>
          )}
          <SavedShifts files={business.files} />
          <PeriodEntry
            key={formKey}
            periods={periods}
            product={business.profile.product}
            knownMachines={business.profile.baseline.machines.map((m) => m.name)}
            onChange={setPeriods}
          />
          <div className="button-group">
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() => void addTyped()}
            >
              Провери и добави смените
            </button>
            <button
              type="button"
              className="button subtle"
              disabled={busy}
              onClick={keepDraft}
            >
              Запази като незавършена
            </button>
          </div>
        </div>
      ) : (
      <form
        key={business.id}
        onSubmit={activateSet}
        className="dataset-set-form"
      >
        <h3>Качване на CSV набор</h3>
        <p className="muted">
          Файлът със смени за основния период е задължителен. Престоите са по
          желание, но без тях страниците с причини за спирания остават празни.
        </p>
        <div className="two-columns">
          {fileSlots.map((item) => (
            <label key={item.key}>
              {item.label}
              {item.required ? " *" : ""}
              <input
                type="file"
                accept=".csv,text/csv"
                required={item.required}
                disabled={busy}
                onChange={(event) => selectFile(item.key, event)}
              />
            </label>
          ))}
        </div>
        <button className="button primary" disabled={busy}>
          Провери и активирай набора
        </button>
      </form>
      )}
      {preview && Object.keys(business.files).length > 0 && (
        <div className="am-toolbar">
          <label>
            Период за активиране
            <select
              aria-label="Период за активиране"
              value={slot}
              onChange={(e) => setSlot(e.target.value as FileSlot)}
            >
              {fileSlots
                .filter((s) => s.kind === preview.kind)
                .map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
            </select>
          </label>
          <button
            className="button primary"
            disabled={busy}
            onClick={() => {
              if (
                !confirmTranslated(
                  "Да активирам този файл за всички потребители на избраната фирма?",
                )
              )
                return;
              void guarded(async () => {
                const files = await currentFiles();
                files[slot] = { name: preview.name, text: preview.text };
                await apply(
                  files,
                  {
                    kind: "user",
                    label: "Потребителски активиран набор",
                    attribution:
                      "Предоставен от фирмения администратор; произходът изисква проверка.",
                    license: "User provided — verify rights",
                  },
                  preview.name,
                );
              });
            }}
          >
            Активирай проверения файл
          </button>
        </div>
      )}
      {error && <Note tone="error">{error}</Note>}
      {message && <p role="status">{message}</p>}
      {versions.length > 0 && (
        <Collapsible
          title="Архив на версиите"
          count={versions.length}
          hint="Всяко добавяне или качване пази предишното състояние."
        >
                {(showAll ? versions : versions.slice(0, 3)).map((version) => (
            <div className="am-record" key={version.id}>
              <strong>{version.name}</strong>
              <small>
                {version.created} · {version.source.label}
              </small>
              <div className="button-group">
                <button
                  className="button subtle"
                  disabled={busy}
                  onClick={() => {
                    if (confirmTranslated("Да възстановя тази версия за фирмата?"))
                      void guarded(() =>
                        apply(version.files, version.source, version.name),
                      );
                  }}
                >
                  Активирай версията
                </button>
                <DownloadButton
                  filename={`dataset-${version.id}.json`}
                  data={version}
                />
              </div>
            </div>
          ))}
          {versions.length > 3 && (
            <button
              type="button"
              className="text-button"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? "Покажи само последните 3" : `Покажи всички ${versions.length}`}
            </button>
          )}
        </Collapsible>
      )}
    </Panel>
  );
}

/** The shifts already in the factory's data, folded away until asked for. */
function SavedShifts({ files }: { files: BusinessFiles }) {
  const [openRow, setOpenRow] = useState<string | null>(null);
  const read = (period: "before" | "after") => {
    try {
      return savedShifts(files[`${period}Oee`]?.text).map((r) => ({
        ...r,
        period,
      }));
    } catch {
      return [];
    }
  };
  const rows = [...read("before"), ...read("after")];
  if (!rows.length) return null;
  const hasAfter = rows.some((r) => r.period === "after");
  const min = (seconds: number) =>
    `${Math.round(seconds / 60).toLocaleString("bg-BG")} мин.`;
  const pc = (v: number) => `${(v * 100).toFixed(1)} %`;
  const day = (iso: string) => iso.split("-").reverse().join(".");
  return (
    <Collapsible
      title="Вече записани смени"
      count={rows.length}
      hint="Натиснете смяна, за да видите всичко за нея. Еднаква смяна не се записва втори път."
    >
      <div className="saved-shifts">
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Смяна</th>
              {hasAfter && <th>Период</th>}
              <th>Произведени</th>
              <th>Годни</th>
              <th>OEE</th>
              <th aria-label="Подробности" />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 60).map((r) => {
              const key = `${r.period}-${r.sourceRow}`;
              const open = openRow === key;
              const stops = open
                ? stopsOn(files[`${r.period}Downtime`]?.text, r.date)
                : [];
              return (
                <Fragment key={key}>
                  <tr
                    className={`saved-row ${open ? "open" : ""}`}
                    tabIndex={0}
                    aria-expanded={open}
                    onClick={() => setOpenRow(open ? null : key)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setOpenRow(open ? null : key);
                      }
                    }}
                  >
                    <td>{day(r.date)}</td>
                    <td>{r.name || "—"}</td>
                    {hasAfter && (
                      <td>{r.period === "after" ? "Сравнение" : "Основен"}</td>
                    )}
                    <td>{r.total.toLocaleString("bg-BG")}</td>
                    <td>{r.good.toLocaleString("bg-BG")}</td>
                    <td>{pc(r.oee)}</td>
                    <td>
                      <ChevronDown className="saved-chevron" size={14} />
                    </td>
                  </tr>
                  {open && (
                    <tr className="saved-detail">
                      <td colSpan={hasAfter ? 7 : 6}>
                        <div className="saved-detail-grid">
                          <div>
                            <span>Наличност</span>
                            <b>{pc(r.availability)}</b>
                          </div>
                          <div>
                            <span>Производителност</span>
                            <b>{pc(r.performance)}</b>
                          </div>
                          <div>
                            <span>Качество</span>
                            <b>{pc(r.quality)}</b>
                          </div>
                          <div>
                            <span>OEE</span>
                            <b>{pc(r.oee)}</b>
                          </div>
                          <div>
                            <span>Работно време</span>
                            <b>{min(r.plannedSeconds)}</b>
                          </div>
                          <div>
                            <span>Непланиран престой</span>
                            <b>{min(r.unplannedStopSeconds)}</b>
                          </div>
                          <div>
                            <span>Планиран престой</span>
                            <b>{min(r.plannedStopSeconds)}</b>
                          </div>
                          <div>
                            <span>Бавна работа</span>
                            <b>{min(r.slowSeconds)}</b>
                          </div>
                          <div>
                            <span>Възможни бройки</span>
                            <b>{Math.round(r.idealQuantity).toLocaleString("bg-BG")}</b>
                          </div>
                          <div>
                            <span>Брак</span>
                            <b>{(r.total - r.good).toLocaleString("bg-BG")}</b>
                          </div>
                        </div>
                        <h5>Престои на {day(r.date)}</h5>
                        {stops.length ? (
                          <ul className="saved-stops">
                            {stops.map((st) => (
                              <li key={st.sourceRow}>
                                <span>
                                  {st.start.slice(11)}–{st.end.slice(11)}
                                </span>
                                <strong>{st.location}</strong>
                                <span>{st.cause}</span>
                                <b>{st.minutes} мин.</b>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="micro">
                            Няма записани отделни престои за този ден.
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {rows.length > 60 && (
          <p className="micro">Показани са последните 60 от {rows.length}.</p>
        )}
      </div>
    </Collapsible>
  );
}
