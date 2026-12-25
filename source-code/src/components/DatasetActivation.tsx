import { csvText, wholeShift } from "../domain/data";
import { confirmTranslated, uiLocale } from "../i18n/translate";
import {
  Fragment,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import type { OpenBusiness } from "../lib/businesses";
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
import { Panel, Note, DownloadButton, percent } from "./ui";
import { ChevronDown, PenLine, Trash2, UploadCloud } from "lucide-react";
import {
  AUTO_DRAFT,
  draftLabel,
  keepTyped,
  readDrafts,
  removeDraft,
  saveDraft,
  type ShiftDraft,
} from "../lib/shift-drafts";
import { Collapsible, PeriodEntry } from "./ManualEntry";
import { Unfold } from "./Unfold";
import {
  isBlankPeriod,
  isBlankShift,
  newPeriods,
  nextEntry,
  periodFiles,
  shiftsAlreadyOn,
  nameOf,
  savedShifts,
  withoutRow,
  withoutStopOf,
  stopsOn,
  openingShift,
  type ManualPeriods,
  type WantedShift,
} from "../domain/manual-entry";
import type { FactoryProfile } from "../domain/factories";
export function DatasetActivation({
  business,
  owner,
  preview,
  onActivate,
  wanted,
  children,
  rest,
}: {
  business?: OpenBusiness;
  owner?: string;
  preview: { name: string; kind: "oee" | "downtime"; text: string } | null;
  onActivate?: (
    files: BusinessFiles,
    source: FactoryProfile["source"],
  ) => Promise<void>;
  /** A missing shift someone tapped: the form opens on it. */
  wanted?: WantedShift | null;
  /** The CSV check: it stands between the form and activating what it read. */
  children?: ReactNode;
  /** The files of the factory and their history, after all of that. */
  rest?: ReactNode;
}) {
  const [saved] = useState(() =>
    owner && business ? readDrafts(owner, business.id) : [],
  );
  const unsent = saved.find((d) => d.id === AUTO_DRAFT);
  const [slot, setSlot] = useState<FileSlot>("beforeOee"),
    [versions, setVersions] = useState<DatasetVersion[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(
      unsent
        ? "Върнахме смените, които не бяхте добавили. Проверете ги и ги добавете."
        : "",
    ),
    [statusAt, setStatusAt] = useState<"form" | "file">("form"),
    [entry, setEntry] = useState<"manual" | "file">("manual"),
    // Asked for by hand; otherwise the CSV tools follow the way of adding.
    [filesOpen, setFilesOpen] = useState<boolean>(),
    [periods, setPeriods] = useState<ManualPeriods>(
      () => unsent?.periods ?? newPeriods(business?.files),
    ),
    [showAll, setShowAll] = useState(false),
    [drafts, setDrafts] = useState<ShiftDraft[]>(saved),
    [kept, setKept] = useState(false),
    [draftId, setDraftId] = useState<string | null>(null),
    [formKey, setFormKey] = useState(0);
  useEffect(() => {
    if (owner && business)
      setKept(keepTyped(owner, business.id, periods, draftId ?? undefined));
  }, [periods, draftId]);
  useEffect(() => {
    if (!wanted) return;
    setEntry("manual");
    setPeriods((p) => {
      const card = { ...openingShift(business?.files.beforeOee?.text), ...wanted };
      return {
        ...p,
        before: {
          ...p.before,
          shifts: [...p.before.shifts.filter((s) => !isBlankShift(s)), card],
        },
      };
    });
    setFormKey((k) => k + 1);
  }, [wanted]);
  const namedDrafts = drafts.filter((d) => d.id !== AUTO_DRAFT);
  function keepDraft() {
    if (!owner || !business) return;
    setError("");
    setStatusAt("form");
    try {
      const d = saveDraft(owner, business.id, periods, draftId ?? undefined);
      removeDraft(owner, business.id, AUTO_DRAFT);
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
            { name: file.name, text: await csvText(file) },
          ]),
        ),
      ) as BusinessFiles;
      await apply(
        files,
        {
          kind: "user",
          label: "Потребителски активиран набор",
          attribution: "Предоставен от фирмения администратор.",
          license: "Посочва се от собственика на данните",
        },
        "CSV набор",
      );
      form.reset();
      setSelection({});
    });
  }
  async function addTyped() {
    if (busy) return;
    await guarded(async () => {
      const current = await currentFiles();
      const typed = [...periods.before.shifts, ...periods.after.shifts].filter(
        (s) => !isBlankShift(s),
      );
      const dates = typed.map((s) => s.date);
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
      const { files, added: count, skipped, stops } = periodFiles(periods, current);
      if (!count && !stops) {
        setMessage(
          "Тези смени вече са записани без промяна. Нищо не е добавено.",
        );
        return;
      }
      const names = typed.map(
        (s) =>
          `${s.date.split("-").reverse().join(".")}${nameOf(s) ? ` ${nameOf(s)}` : ""}`,
      );
      await apply(
        files,
        {
          kind: "user",
          label: "Потребителски активиран набор",
          attribution:
            "Смени, въведени ръчно от фирмения администратор; произходът изисква проверка.",
          license: "Посочва се от собственика на данните",
        },
        !names.length
          ? `Престои: ${stops}`
          : names.length <= 3
            ? `Смени: ${names.join(", ")}`
            : `Смени: ${names.slice(0, 2).join(", ")} и още ${names.length - 2}`,
      );
      if (draftId && owner && business) {
        removeDraft(owner, business.id, draftId);
        setDrafts(readDrafts(owner, business.id));
        setDraftId(null);
      }
      setPeriods({
        before: nextEntry(periods.before),
        after: nextEntry(periods.after),
      });
      setMessage(
        [
          count && `Добавени смени: ${count}.`,
          stops && `Добавени престои: ${stops}.`,
          skipped && `Пропуснати като вече записани: ${skipped}.`,
        ]
          .filter(Boolean)
          .join(" "),
      );
    });
  }
  async function removeSaved(slot: "beforeOee" | "afterOee", row: SavedRow) {
    const file = business?.files[slot];
    const label = `${row.date.split("-").reverse().join(".")}${row.name ? ` ${row.name}` : ""}`;
    if (
      busy ||
      !file ||
      !confirmTranslated(
        `Да изтрия ли тази смяна? Предишната версия остава в архива на този браузър.\n${label}`,
      )
    )
      return;
    await guarded(async () => {
      const files = structuredClone(business!.files);
      const text = withoutRow(file.text, row.sourceRow);
      const its = slot === "beforeOee" ? "beforeDowntime" : "afterDowntime";
      const stops = withoutStopOf(files[its]?.text, row);
      if (stops) files[its] = { ...files[its]!, text: stops };
      else delete files[its];
      if (savedShifts(text).length) files[slot] = { ...file, text };
      else if (slot === "afterOee" && !files.afterDowntime) delete files[slot];
      else
        throw Error(
          "Това е единствената смяна за периода. Първо добавете вярната, после изтрийте тази.",
        );
      await apply(files, business!.profile.source, `Без смяна: ${label}`);
      setMessage(`Изтрита смяна: ${label}.`);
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
    const already = (await datasetVersions(owner, business.id)).some(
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
    await onActivate(files, source);
    // Active already: without room for its copy here, the next change makes one.
    await archiveDataset({
      owner,
      workspace: business.id,
      name,
      files,
      source,
    }).catch(() => {});
    setVersions(await datasetVersions(owner, business.id));
    setMessage(
      "Наборът е активен за фирмата. Предишната версия е архивирана в този браузър.",
    );
  }
  async function guarded(
    action: () => Promise<void>,
    at: "form" | "file" = "form",
  ) {
    setBusy(true);
    setStatusAt(at);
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
  if (business?.role !== "administrator" || !owner || !onActivate)
    return (
      <>
        {children}
        {rest}
      </>
    );
  const showFiles = filesOpen ?? entry === "file";
  const status = (
    <>
      {error && <Note tone="error">{error}</Note>}
      {message && <p role="status">{message}</p>}
    </>
  );
  return (
    <>
      <Panel title="Активни данни и версии">
        <div className="entry-choice" role="group" aria-label="Начин на добавяне">
          <button
            type="button"
            className={entry === "manual" ? "selected" : ""}
            aria-pressed={entry === "manual"}
            onClick={() => {
              setEntry("manual");
              setFilesOpen(undefined);
            }}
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
            onClick={() => {
              setEntry("file");
              setFilesOpen(undefined);
            }}
          >
            <UploadCloud size={20} />
            <strong>Качи CSV набор</strong>
            <small>Замества целия набор с нови файлове.</small>
          </button>
        </div>
        {entry === "manual" ? (
          <div className="dataset-manual">
            {namedDrafts.length > 0 && (
              <Collapsible
                title="Незавършени смени"
                count={namedDrafts.length}
                hint="Смени, които още текат или не са попълнени докрай. Заредете, довършете и добавете."
              >
                <ul className="draft-list">
                  {namedDrafts.map((d) => (
                    <li key={d.id} className={d.id === draftId ? "current" : ""}>
                      <span>
                        <strong>{draftLabel(d)}</strong>
                        <small>
                          Запазена {new Date(d.saved).toLocaleString(uiLocale(), {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </small>
                      </span>
                      <button
                        type="button"
                        className="button subtle"
                        onClick={() => {
                          // What is in the form goes to the list, not away.
                          if (
                            !draftId &&
                            !(
                              isBlankPeriod(periods.before) &&
                              isBlankPeriod(periods.after)
                            )
                          )
                            saveDraft(owner, business.id, periods);
                          removeDraft(owner, business.id, AUTO_DRAFT);
                          setDrafts(readDrafts(owner, business.id));
                          setStatusAt("form");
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
            <SavedShifts files={business.files} busy={busy} onRemove={removeSaved} />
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
            <p className="micro muted">
              Новите смени се добавят към сегашните. Старите остават непроменени,
              а предишната версия се архивира.
            </p>
            {kept && (
              <p className="micro muted">
                Въведеното се пази само в този браузър, докато го добавите.
              </p>
            )}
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
          <div className="upload-grid">
            {fileSlots.map((item) => (
              <div className="setup-upload" key={item.key}>
                <label className={selection[item.key] ? "chosen" : undefined}>
                  <UploadCloud size={20} />
                  <strong>
                    {item.label}
                    {item.required ? " *" : ""}
                  </strong>
                  <span>{selection[item.key]?.name ?? "Избери CSV UTF-8"}</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    required={item.required}
                    disabled={busy}
                    onChange={(event) => selectFile(item.key, event)}
                  />
                </label>
              </div>
            ))}
          </div>
          <button className="button primary" disabled={busy}>
            Провери и активирай набора
          </button>
        </form>
        )}
        {statusAt === "form" && status}
        <Note>
          Активирането променя общите графики на тази фирма. CSV оригиналите
          остават непроменени. Възстановимите версии тук са само в този браузър и
          профил; изтегляйте архив преди смяна на устройство. Сървърният архив на
          отделни импорти е в „CSV файлове“ по-долу.
        </Note>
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
                  {new Date(version.created).toLocaleString(uiLocale(), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}{" "}
                  · {version.source.label}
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
      <button
        type="button"
        className="button subtle overview-more"
        aria-expanded={showFiles}
        onClick={() => setFilesOpen(!showFiles)}
      >
        {showFiles ? "Скрий CSV файловете" : "CSV файлове: проверка, произход и история"}{" "}
        <ChevronDown size={15} />
      </button>
      <Unfold open={showFiles}>
      {children}
        {preview && Object.keys(business.files).length > 0 && (
          <Panel title="Активиране на проверения файл">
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
                      license: "Посочва се от собственика на данните",
                    },
                    preview.name,
                  );
                }, "file");
              }}
            >
              Активирай проверения файл
            </button>
          </div>
          {statusAt === "file" && status}
          </Panel>
        )}
      {rest}
      </Unfold>
    </>
  );
}

/** The shifts already in the factory's data, folded away until asked for. */
type SavedRow = ReturnType<typeof savedShifts>[number];
export function SavedShifts({
  files,
  busy,
  onRemove,
}: {
  files: BusinessFiles;
  busy?: boolean;
  /** Only administrators may take a wrong shift out. */
  onRemove?: (slot: "beforeOee" | "afterOee", row: SavedRow) => void;
}) {
  const [openRow, setOpenRow] = useState<string | null>(null),
    [folding, setFolding] = useState<string | null>(null),
    [shown, setShown] = useState(60);
  // Parsed once per data set, not on every key typed in the form above.
  const rows = useMemo(() => {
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
    return [...read("before"), ...read("after")];
  }, [files]);
  if (!rows.length) return null;
  // One row at a time; the one before stays until it has folded back.
  const toggle = (key: string) => {
    setFolding(openRow);
    setOpenRow(openRow === key ? null : key);
  };
  const hasAfter = rows.some((r) => r.period === "after");
  const min = (seconds: number) =>
    `${Math.round(seconds / 60).toLocaleString(uiLocale())} мин.`;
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
              {hasAfter && <th className="wide-only">Период</th>}
              <th className="wide-only">Произведени</th>
              <th className="wide-only">Годни</th>
              <th>Ефективност</th>
              <th aria-label="Подробности" />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((r) => {
              // With the date and the name: after one is taken out the next has its row number.
              const key = `${r.period}-${r.sourceRow}-${r.date}-${r.name}`;
              const open = openRow === key;
              const here = open || folding === key;
              const stops = here
                ? stopsOn(files[`${r.period}Downtime`]?.text, r.date)
                : [];
              return (
                <Fragment key={key}>
                  <tr
                    className={`saved-row ${open ? "open" : ""}`}
                    tabIndex={0}
                    aria-expanded={open}
                    onClick={() => toggle(key)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggle(key);
                      }
                    }}
                  >
                    <td>
                      {day(r.date)}
                      {hasAfter && (
                        <small className="narrow-only">
                          {r.period === "after" ? "Сравнение" : "Основен"}
                        </small>
                      )}
                    </td>
                    <td>{r.name || "—"}</td>
                    {hasAfter && (
                      <td className="wide-only">
                        {r.period === "after" ? "Сравнение" : "Основен"}
                      </td>
                    )}
                    <td className="wide-only">{r.total.toLocaleString(uiLocale())}</td>
                    <td className="wide-only">{r.good.toLocaleString(uiLocale())}</td>
                    <td>{percent(r.oee)}</td>
                    <td>
                      <ChevronDown className="saved-chevron" size={14} />
                    </td>
                  </tr>
                  {here && (
                    <tr className="saved-detail">
                      <td colSpan={hasAfter ? 7 : 6}>
                        <Unfold
                          open={open}
                          appear
                          onFolded={() => setFolding((k) => (k === key ? null : k))}
                        >
                        {onRemove && (
                          <button
                            type="button"
                            className="button subtle"
                            disabled={busy}
                            onClick={() => onRemove(`${r.period}Oee`, r)}
                          >
                            <Trash2 size={14} /> Изтрий смяната
                          </button>
                        )}
                        <div className="saved-detail-grid">
                          <div>
                            <span>Наличност</span>
                            <b>{percent(r.availability)}</b>
                          </div>
                          <div>
                            <span>Производителност</span>
                            <b>{percent(r.performance)}</b>
                          </div>
                          <div>
                            <span>Качество</span>
                            <b>{percent(r.quality)}</b>
                          </div>
                          <div>
                            <span>Ефективност</span>
                            <b>{percent(r.oee)}</b>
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
                            <b>{Math.round(r.idealQuantity).toLocaleString(uiLocale())}</b>
                          </div>
                          <div>
                            <span>Произведени</span>
                            <b>{r.total.toLocaleString(uiLocale())}</b>
                          </div>
                          <div>
                            <span>Годни</span>
                            <b>{r.good.toLocaleString(uiLocale())}</b>
                          </div>
                          <div>
                            <span>Брак</span>
                            <b>{(r.total - r.good).toLocaleString(uiLocale())}</b>
                          </div>
                        </div>
                        <h5>Престои на {day(r.date)}</h5>
                        {stops.length ? (
                          <ul className="saved-stops">
                            {stops.map((st) => (
                              <li key={st.sourceRow}>
                                <span>
                                  {wholeShift(st)
                                    ? st.note.split(" · ")[0]
                                    : `${st.start.slice(11)}–${st.end.slice(11)}`}
                                </span>
                                {st.location !== "-" && (
                                  <strong>{st.location}</strong>
                                )}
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
                        </Unfold>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {rows.length > shown && (
          <>
            <p className="micro">
              Показани са първите {shown} от {rows.length}.
            </p>
            <button
              type="button"
              className="text-button"
              onClick={() => setShown((n) => n + 200)}
            >
              Покажи още смени
            </button>
          </>
        )}
      </div>
    </Collapsible>
  );
}
