import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  AlertTriangle,
  ArrowDown,
  Check,
  ChevronDown,
  PenLine,
  CheckCircle2,
  Download,
  Factory,
  FileSpreadsheet,
  LoaderCircle,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  businessTemplates,
  buildBusinessProfile,
  csvHeaders,
  fileSlots,
  MAX_MACHINES,
  MIN_MACHINES,
  newMachine,
  parseBusinessFiles,
  stopsUploaded,
  templateFiles,
  type BusinessFiles,
  type FileSlot,
} from "../domain/onboarding";
import { csvText } from "../domain/data";
import {
  layoutOptions,
  moveMachine,
  normalizeBuffers,
  settingsFromProfile,
} from "../domain/layout";
import {
  validateFactoryProfile,
  type FactoryProfile,
} from "../domain/factories";
import { createSimulation } from "../domain/simulation";
import {
  isBlankPeriod,
  newPeriods,
  periodFiles,
  type ManualPeriods,
} from "../domain/manual-entry";
import { PeriodEntry } from "./ManualEntry";
import { confirmTranslated } from "../i18n/translate";
import { FactoryContext } from "../lib/factory-context";
import { FactoryLine } from "./FactoryLine";
import { MachinePicker } from "./MachineCatalog";
import { Field, Note, download } from "./ui";
const steps = [
  "Производство",
  "Вашата фабрика",
  "Данни",
  "Линия и машини",
  "Преглед",
];
export function BusinessWizard({
  cloud,
  onClose,
  onCreate,
}: {
  cloud: boolean;
  onClose: () => void;
  onCreate: (profile: FactoryProfile, files: BusinessFiles) => Promise<void>;
}) {
  const [step, setStep] = useState(0),
    [dir, setDir] = useState<"forward" | "back">("forward"),
    [templateId, setTemplate] = useState("custom"),
    [name, setName] = useState(""),
    [product, setProduct] = useState(""),
    [mode, setMode] = useState<"demo" | "upload">("upload"),
    [files, setFiles] = useState<BusinessFiles>({}),
    [entry, setEntry] = useState<"file" | "manual">("manual"),
    [manualPeriods, setManualPeriods] = useState<ManualPeriods>(newPeriods),
    [profile, setProfile] = useState<FactoryProfile | null>(null),
    [selected, setSelected] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const [id] = useState(() => `factory-${crypto.randomUUID().slice(0, 8)}`);
  const root = useRef<HTMLDialogElement>(null),
    close = useRef<HTMLButtonElement>(null),
    opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const dialog = root.current;
    opener.current = document.activeElement as HTMLElement;
    dialog?.showModal();
    close.current?.focus();
    return () => {
      dialog?.close();
      opener.current?.focus();
    };
  }, []);
  useEffect(() => {
    root.current?.querySelector(".wizard-body")?.scrollTo({ top: 0 });
  }, [step]);
  const lastValid = useRef<FactoryProfile | null>(null),
    proposed = useRef("");
  if (profile) {
    try {
      validateFactoryProfile(profile);
      lastValid.current = profile;
    } catch {}
  }
  const preview = lastValid.current;
  const template = businessTemplates.find((t) => t.id === templateId)!;
  const quality = useMemo(() => {
    try {
      return Object.keys(files).length ? parseBusinessFiles(files) : null;
    } catch {
      return null;
    }
  }, [files]);
  const typed =
    name !== (template.profile?.name ?? "") ||
    product !== (template.profile?.product ?? "") ||
    !isBlankPeriod(manualPeriods.before) ||
    !isBlankPeriod(manualPeriods.after) ||
    (mode === "upload" && Object.keys(files).length > 0);
  function leave() {
    if (
      !busy &&
      (!typed ||
        confirmTranslated(
          "Да затворя ли? Въведеното за новата фабрика ще се изгуби.",
        ))
    )
      onClose();
  }
  function choose(id: string) {
    if (id === templateId) return;
    const t = businessTemplates.find((t) => t.id === id)!;
    setTemplate(id);
    setName(t.profile?.name ?? "");
    setProduct(t.profile?.product ?? "");
    setMode(t.profile ? "demo" : "upload");
    setFiles({});
    setProfile(null);
    setConfirmed(false);
  }
  async function pick(slot: FileSlot, file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      if (file.size > 15000000)
        throw Error("Максимален размер на файл: 15 MB.");
      if (!file.name.toLowerCase().endsWith(".csv"))
        throw Error(
          "Изберете CSV, а не Excel файл. Експортирайте Excel като CSV UTF-8.",
        );
      const text = await csvText(file);
      setFiles((previous) => ({
        ...previous,
        [slot]: { name: file.name, text },
      }));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function next() {
    setError("");
    setBusy(true);
    try {
      if (step === 1 && (!name.trim() || !product.trim()))
        throw Error("Попълнете име на фабриката и продукт.");
      if (step === 2) {
        const selectedFiles =
          mode === "demo" && template.profile
            ? await templateFiles(template.profile)
            : entry === "manual"
              ? periodFiles(manualPeriods).files
              : files;
        parseBusinessFiles(selectedFiles);
        setFiles(selectedFiles);
        const built = buildBusinessProfile({
            id,
            name,
            product,
            templateId,
            files: mode === "upload" ? selectedFiles : undefined,
          }),
          machines = JSON.stringify(built.baseline.machines);
        // The same machines as last time: what was named and ordered stays.
        setProfile(
          profile && machines === proposed.current
            ? {
                ...built,
                layout: profile.layout,
                productVisual: profile.productVisual,
                baseline: {
                  ...built.baseline,
                  machines: profile.baseline.machines,
                },
              }
            : built,
        );
        proposed.current = machines;
      }
      if (step === 3) {
        if (!profile) throw Error("Първо проверете файловете.");
        validateFactoryProfile(profile);
      }
      if (step === 4) {
        if (!profile || !confirmed)
          throw Error("Потвърдете, че сте проверили данните и допусканията.");
        await onCreate(
          { ...profile, initialLayout: settingsFromProfile(profile) },
          files,
        );
        return;
      }
      setDir("forward");
      setStep((s) => s + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const manualMachines = mode === "upload" && !stopsUploaded(files);
  function setMachines(
    update: (
      machines: FactoryProfile["baseline"]["machines"],
    ) => FactoryProfile["baseline"]["machines"],
  ) {
    if (profile)
      setProfile({
        ...profile,
        baseline: {
          ...profile.baseline,
          machines: update(profile.baseline.machines),
        },
      });
  }
  function addMachine() {
    if (!profile || profile.baseline.machines.length >= MAX_MACHINES) return;
    setMachines((list) => normalizeBuffers([...list, newMachine(list)]));
    setSelected(profile.baseline.machines.length);
  }
  function removeMachine(index: number) {
    if (!profile || profile.baseline.machines.length <= MIN_MACHINES) return;
    setMachines((list) => normalizeBuffers(list.filter((_, j) => j !== index)));
    setSelected((s) => Math.max(0, Math.min(s, profile.baseline.machines.length - 2)));
  }
  function move(from: number, to: number) {
    if (profile)
      setProfile({
        ...profile,
        baseline: {
          ...profile.baseline,
          machines: moveMachine(profile.baseline.machines, from, to),
        },
      });
    setSelected(to);
  }
  return (
    <dialog
      ref={root}
      className="business-wizard"
      aria-labelledby="wizard-title"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClick={(e) => {
        if (e.target === root.current) leave();
      }}
    >
      <div className="wizard-shell">
        <aside className="wizard-sidebar">
          <span className="wizard-symbol">
            <Factory size={25} />
          </span>
          <span className="eyebrow">Нова фабрика</span>
          <h2 id="wizard-title">
            Вашата фабрика.
            <br />
            <span>Вашият процес.</span>
          </h2>
          <p>От производствени данни до работеща симулация.</p>
          <ol>
            {steps.map((label, i) => (
              <li
                key={label}
                className={i === step ? "current" : i < step ? "done" : ""}
                aria-current={i === step ? "step" : undefined}
              >
                <span>
                  {i < step ? (
                    <Check size={13} />
                  ) : (
                    String(i + 1).padStart(2, "0")
                  )}
                </span>
                {label}
              </li>
            ))}
          </ol>
          <div className="wizard-storage">
            <span className="small-dot" />
            {cloud ? "Защитено фирмено пространство" : "Локална подготовка"}
            <small>
              {cloud
                ? "Достъп само за добавените членове."
                : "Запис само за този потребител в браузъра."}
            </small>
          </div>
        </aside>
        <div className="wizard-main">
          <header>
            <span className="eyebrow">
              СТЪПКА {step + 1} / {steps.length}
            </span>
            <button
              ref={close}
              className="icon-button"
              aria-label="Затвори добавянето на фабрика"
              disabled={busy}
              onClick={leave}
            >
              <X size={20} />
            </button>
          </header>
          <div
            className="wizard-body"
            key={step}
            data-dir={dir}
            onKeyDown={(e) => {
              if (step === 1 && e.key === "Enter" && !busy) void next();
            }}
          >
            {step === 0 && (
              <>
                <span className="badge">
                  <Sparkles size={12} /> Ново работно пространство
                </span>
                <h3>Какво произвеждате?</h3>
                <p className="muted">
                  Изберете начална конфигурация. След това я адаптирайте към
                  вашия процес.
                </p>
                <div className="business-template-grid">
                  {businessTemplates.map((t) => (
                    <button
                      className={`business-template ${templateId === t.id ? "selected" : ""}`}
                      aria-pressed={templateId === t.id}
                      key={t.id}
                      onClick={() => choose(t.id)}
                    >
                      <span className="template-icon">{t.icon}</span>
                      <small>{t.tag}</small>
                      <strong>{t.title}</strong>
                      <p>{t.description}</p>
                      <span className="template-check">
                        {templateId === t.id ? (
                          <Check size={16} />
                        ) : (
                          <Plus size={16} />
                        )}
                      </span>
                    </button>
                  ))}
                </div>
                <Note>
                  Демо производствата показват възможностите на модела. За
                  реален анализ добавете собствените си измервания.
                </Note>
              </>
            )}
            {step === 1 && (
              <>
                <h3>Дайте име на производството.</h3>
                <p className="muted">
                  Тези имена ще се показват в менюто, анализите и симулатора.
                </p>
                <Field label="Име на фабриката">
                  <input
                    aria-label="Име на новата фабрика"
                    autoFocus
                    value={name}
                    maxLength={200}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field label="Какво произвежда фабриката?">
                  <input
                    aria-label="Продукт на новата фабрика"
                    value={product}
                    maxLength={100}
                    onChange={(e) => setProduct(e.target.value)}
                  />
                </Field>
                <div className="setup-summary">
                  <Factory size={30} />
                  <div>
                    <strong>{name || "Вашата фабрика"}</strong>
                    <span>{product || "Вашият продукт"}</span>
                  </div>
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h3>
                  {mode === "upload" && entry === "manual"
                    ? "Въведете данните от смените."
                    : "Започнете с проверени файлове."}
                </h3>
                <p className="muted">
                  {mode === "upload" && entry === "manual"
                    ? "Нужни са само смените: дата, време, скорост и бройки. Престоите са по желание. Ефективността се изчислява автоматично."
                    : "Нужен е само CSV с производствените смени. Файлът с престои е по желание: без него машините се въвеждат ръчно. Втори период е нужен само за сравнение."}
                </p>
                {template.profile && (
                  <div className="segmented data-mode">
                    <button
                      className={mode === "demo" ? "active" : ""}
                      onClick={() => {
                        setMode("demo");
                        setFiles({});
                      }}
                    >
                      Използвай примерните данни
                    </button>
                    <button
                      className={mode === "upload" ? "active" : ""}
                      onClick={() => {
                        setMode("upload");
                        setFiles({});
                      }}
                    >
                      Качи мои CSV
                    </button>
                  </div>
                )}
                {mode === "demo" && template.profile ? (
                  <div className="demo-source-card">
                    <FileSpreadsheet size={30} />
                    <h4>{template.profile.name}</h4>
                    <p>{template.profile.source.attribution}</p>
                    <span className="badge">
                      {template.profile.source.label}
                    </span>
                    <p className="micro">
                      Ще се заредят четири файла. При новата фабрика произходът
                      остава видим.
                    </p>
                    {fileSlots.map((slot) => {
                      const period = slot.key.startsWith("before")
                        ? "before"
                        : "after";
                      return (
                        <a
                          key={slot.key}
                          className="text-button"
                          download
                          href={
                            template.profile!.datasets[period][
                              slot.kind === "oee" ? "oee" : "downtime"
                            ]
                          }
                        >
                          {slot.label} <Download size={12} />
                        </a>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <div
                      className="entry-choice"
                      role="group"
                      aria-label="Начин на въвеждане"
                    >
                      <button
                        type="button"
                        className={entry === "manual" ? "selected" : ""}
                        aria-pressed={entry === "manual"}
                        onClick={() => setEntry("manual")}
                      >
                        <PenLine size={20} />
                        <strong>Попълни тук</strong>
                        <small>
                          Поле по поле, с подсказки. Без файлове и без грешки
                          във формата.
                        </small>
                        <span className="badge">Препоръчано</span>
                      </button>
                      <button
                        type="button"
                        className={entry === "file" ? "selected" : ""}
                        aria-pressed={entry === "file"}
                        onClick={() => setEntry("file")}
                      >
                        <UploadCloud size={20} />
                        <strong>Качи CSV</strong>
                        <small>Ако вече имаш таблица във формата на шаблона.</small>
                      </button>
                    </div>
                    {entry === "manual" ? (
                      <PeriodEntry
                        periods={manualPeriods}
                        product={product}
                        onChange={setManualPeriods}
                      />
                    ) : (
                    <>
                    <button
                      type="button"
                      className="entry-switch"
                      onClick={() => setEntry("manual")}
                    >
                      <PenLine size={14} /> Нямаш файл? Попълни данните
                      направо тук →
                    </button>
                    <div className="upload-grid">
                      {fileSlots.map((slot) => (
                        <div className="setup-upload" key={slot.key}>
                          <label>
                            <UploadCloud size={20} />
                            <strong>{slot.label}</strong>
                            <small>
                              {slot.required
                                ? "Задължителен"
                                : slot.key === "beforeDowntime"
                                  ? "По желание · без него машините се въвеждат ръчно"
                                  : "По желание · за сравнение"}
                            </small>
                            <span>
                              {files[slot.key]?.name ?? "Избери CSV UTF-8"}
                            </span>
                            <input
                              aria-label={slot.label}
                              type="file"
                              accept=".csv,text/csv"
                              onChange={(e) => {
                                void pick(slot.key, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {files[slot.key] && (
                            <button
                              className="text-button"
                              onClick={() =>
                                setFiles((prev) => {
                                  const next = { ...prev };
                                  delete next[slot.key];
                                  return next;
                                })
                              }
                            >
                              Премахни файла
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="button-group">
                      {(["oee", "downtime"] as const).map((kind) => (
                        <button
                          className="button subtle"
                          key={kind}
                          onClick={() =>
                            download(
                              `FactoryMind-${kind}-EMPTY-TEMPLATE.csv`,
                              csvHeaders[kind].join(",") + "\r\n",
                              "text/csv;charset=utf-8",
                            )
                          }
                        >
                          <Download size={14} />
                          {kind === "oee"
                            ? "Шаблон за смени"
                            : "Шаблон за престои"}
                        </button>
                      ))}
                    </div>
                    <details className="file-guide">
                      <summary>Как да подготвя файловете без грешки?</summary>
                      <ul>
                        <li>
                          Excel → Save As → CSV UTF-8. Първият ред съдържа
                          точните имена на колоните от шаблона.
                        </li>
                        <li>
                          shiftDate / Date: M/D/YY (например 11/25/26). Времеви
                          отметки: YYYY-MM-DD HH:mm.
                        </li>
                        <li>
                          Времето за смените е в секунди, а продължителността на
                          престоите — в минути. Количествата са цели бройки.
                        </li>
                        <li>
                          OEE, Availability, Performance и Quality са дроби
                          (0.85) или изрични проценти (85%). Не ги смесвайте със
                          стойности 85 без знак %.
                        </li>
                        <li>
                          StopType: Unplanned, Planned - Included in OEE или
                          Planned - Not included in OEE.
                        </li>
                        <li>
                          StopLocation трябва да съдържа имената на машините.
                          Поне две различни машини са нужни за серийна линия.
                          Редът се потвърждава на следващата стъпка.
                        </li>
                        <li>
                          Използвайте един и същ период и продукт. Сравнителните
                          два файла се добавят заедно. Общ размер до 15 MB.
                        </li>
                        <li>
                          Отхвърлените записи блокират създаването;
                          предупрежденията се показват и данните не се коригират
                          мълчаливо.
                        </li>
                      </ul>
                    </details>
                    </>
                    )}
                  </>
                )}
                {quality && (
                  <div className="setup-stats">
                    <span>
                      <strong>{quality.before.shifts.data.length}</strong> смени
                    </span>
                    <span>
                      <strong>{quality.before.stops.data.length}</strong>{" "}
                      престоя
                    </span>
                    <span>
                      <strong>
                        {[
                          quality.before.shifts,
                          quality.before.stops,
                          quality.after.shifts,
                          quality.after.stops,
                        ].reduce((n, r) => n + r.report.issues.length, 0)}
                      </strong>{" "}
                      предупреждения
                    </span>
                  </div>
                )}
              </>
            )}
            {step === 3 && profile && (
              <>
                <h3>Подредете вашия процес.</h3>
                <p className="muted">
                  {manualMachines
                    ? "Няма файл с престои, затова машините се въвеждат ръчно. Дайте им имена, изберете изображение от каталога и ги подредете по реда на процеса."
                    : mode === "upload"
                      ? "Машините са разпознати от StopLocation. Редът е по първа поява, а не доказан технологичен процес."
                      : "Началната последователност е от избрания шаблон."}{" "}
                  Потвърдете реда, изображенията и капацитетите.
                </p>
                <div className="layout-choices">
                  {layoutOptions.map((l) => (
                    <button
                      className={`layout-choice ${profile.layout === l.id ? "selected" : ""}`}
                      key={l.id}
                      aria-pressed={profile.layout === l.id}
                      onClick={() => setProfile({ ...profile, layout: l.id })}
                    >
                      <strong>{l.label}</strong>
                      <small>{l.hint}</small>
                    </button>
                  ))}
                </div>
                <Field label="Изображение на продукта">
                  <select
                    value={profile.productVisual}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        productVisual: e.target
                          .value as FactoryProfile["productVisual"],
                      })
                    }
                  >
                    <option value="brick">Тухла</option>
                    <option value="led-bulb">LED крушка</option>
                    <option value="part">Универсален компонент</option>
                  </select>
                </Field>
                <FactoryContext.Provider value={preview ?? profile}>
                  {preview && (
                    <FactoryLine
                      preview
                      config={preview.baseline}
                      state={createSimulation(preview.baseline)}
                      selected={selected}
                      onSelect={setSelected}
                    />
                  )}
                </FactoryContext.Provider>
                <ol className="setup-machines">
                  {profile.baseline.machines.map((m, i) => (
                    <li key={m.id}>
                      <span className="machine-number">{i + 1}</span>
                      {manualMachines ? (
                        <input
                          className="machine-name-input"
                          aria-label={`Име на станция ${i + 1}`}
                          maxLength={60}
                          value={m.name}
                          onChange={(e) =>
                            setMachines((list) =>
                              list.map((v, j) =>
                                i === j ? { ...v, name: e.target.value } : v,
                              ),
                            )
                          }
                        />
                      ) : (
                        <strong>{m.name}</strong>
                      )}
                      <MachinePicker
                        label={`Тип на станция ${i + 1}`}
                        machineName={m.name}
                        value={m.visual ?? "generic"}
                        onChange={(visual) =>
                          setMachines((list) =>
                            list.map((v, j) => (i === j ? { ...v, visual } : v)),
                          )
                        }
                      />
                      <input
                        aria-label={`Капацитет на станция ${i + 1}`}
                        type="number"
                        min={0}
                        max={10000}
                        value={Number.isFinite(m.rate) ? m.rate : ""}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            baseline: {
                              ...profile.baseline,
                              machines: profile.baseline.machines.map((v, j) =>
                                i === j
                                  ? {
                                      ...v,
                                      rate:
                                        e.target.value === ""
                                          ? NaN
                                          : Number(e.target.value),
                                    }
                                  : v,
                              ),
                            },
                          })
                        }
                      />
                      <span className="micro muted">бр./мин.</span>
                      <button
                        className="icon-button"
                        disabled={i === 0}
                        aria-label={`По-рано: ${m.name}`}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        className="icon-button"
                        disabled={i === profile.baseline.machines.length - 1}
                        aria-label={`По-късно: ${m.name}`}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDown size={14} />
                      </button>
                      {manualMachines && (
                        <button
                          className="icon-button"
                          disabled={
                            profile.baseline.machines.length <= MIN_MACHINES
                          }
                          aria-label={`Премахни: ${m.name}`}
                          onClick={() => removeMachine(i)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                {manualMachines && (
                  <button
                    className="button secondary add-machine"
                    disabled={profile.baseline.machines.length >= MAX_MACHINES}
                    onClick={addMachine}
                  >
                    <Plus size={15} /> Добави машина
                  </button>
                )}
                <Note tone="warning">
                  Капацитетите, редът, буферите и отказите са моделни
                  допускания. Проверете ги с технолог. Допълнителните параметри
                  са достъпни в редактора след създаване.
                </Note>
              </>
            )}
            {step === 4 && profile && (
              <>
                <span className="setup-ready">
                  <CheckCircle2 size={30} />
                </span>
                <h3>Готови сте за първия експеримент.</h3>
                <p className="muted">
                  Прегледайте конфигурацията преди създаване.
                </p>
                <div className="review-grid">
                  <div>
                    <span>Фабрика</span>
                    <strong>{profile.name}</strong>
                  </div>
                  <div>
                    <span>Продукт</span>
                    <strong>{profile.product}</strong>
                  </div>
                  <div>
                    <span>Машини</span>
                    <strong>{profile.baseline.machines.length}</strong>
                  </div>
                  <div>
                    <span>Източник</span>
                    <strong>{profile.source.label}</strong>
                  </div>
                  <div>
                    <span>Файлове</span>
                    <strong>{Object.keys(files).length} CSV</strong>
                  </div>
                  <div>
                    <span>Запис</span>
                    <strong>
                      {cloud
                        ? "Supabase · фирмен достъп"
                        : "Локално · само този браузър"}
                    </strong>
                  </div>
                </div>
                <Note>
                  {cloud
                    ? "След създаване можете да добавите администратор или оператор от Настройки → Екип на фабриката."
                    : "За екип и синхронизация е нужна активна облачна връзка. Локалният запис не предоставя фирмена изолация между различни устройства."}
                </Note>
                {quality && (
                  <>
                    <div className="setup-stats">
                      <span>
                        <strong>
                          {quality.before.shifts.data.length +
                            quality.after.shifts.data.length}
                        </strong>{" "}
                        смени
                      </span>
                      <span>
                        <strong>
                          {quality.before.stops.data.length +
                            quality.after.stops.data.length}
                        </strong>{" "}
                        престоя
                      </span>
                    </div>
                    <CheckFindings
                      issues={[
                        quality.before.shifts,
                        quality.before.stops,
                        quality.after.shifts,
                        quality.after.stops,
                      ].flatMap((r) => r.report.issues)}
                    />
                  </>
                )}
                <label
                  className={`setup-consent ${confirmed ? "checked" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  <span className="consent-box" aria-hidden="true">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  <span>
                    Проверих реда и допусканията и имам право да използвам
                    качените данни.
                  </span>
                </label>
              </>
            )}
            {error && (
              <div role="alert">
                <Note tone="error">{error}</Note>
              </div>
            )}
          </div>
          <footer>
            <button
              className="button subtle"
              disabled={step === 0 || busy}
              onClick={() => {
                setError("");
                setDir("back");
                setStep((s) => s - 1);
              }}
            >
              <ArrowLeft size={15} /> Назад
            </button>
            <span className="wizard-step-label">{steps[step]}</span>
            <button
              className="button primary"
              disabled={busy || (step === 4 && !confirmed)}
              onClick={() => void next()}
            >
              {busy ? (
                <LoaderCircle size={16} className="spin" />
              ) : step === 4 ? (
                <Check size={16} />
              ) : null}
              {busy
                ? "Проверяване…"
                : step === 4
                  ? "Създай фабриката"
                  : "Продължи"}
              {!busy && step !== 4 && <ArrowRight size={16} />}
            </button>
          </footer>
        </div>
      </div>
    </dialog>
  );
}

type Issue = {
  row: number;
  field: string;
  message: string;
  severity: "warning" | "error";
};

/** The import check's findings: a count, then the list on demand. */
function CheckFindings({ issues }: { issues: Issue[] }) {
  const [open, setOpen] = useState(false);
  const shown = issues.slice(0, 20);
  if (!issues.length)
    return (
      <div className="check-findings clean">
        <span className="check-icon">
          <CheckCircle2 size={17} />
        </span>
        <div>
          <strong>Проверката не откри проблеми</strong>
          <small>Всички редове са прочетени без предупреждения.</small>
        </div>
      </div>
    );
  return (
    <div className={`check-findings ${open ? "open" : ""}`}>
      <button
        type="button"
        className="check-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="check-icon warn">
          <AlertTriangle size={16} />
        </span>
        <span className="check-title">
          <strong>Предупреждения от проверката</strong>
          <small>Данните са приети. Прегледайте ги преди създаване.</small>
        </span>
        <span className="check-count">{issues.length}</span>
        <ChevronDown className="check-chevron" size={17} />
      </button>
      <div className="check-body">
        <ol>
          {shown.map((r, i) => (
            <li key={i}>
              <span className="check-row">Ред {r.row}</span>
              <span className="check-field">{r.field}</span>
              <span className="check-message">{r.message}</span>
            </li>
          ))}
        </ol>
        {issues.length > shown.length && (
          <p className="check-more">
            Показани са първите {shown.length} от {issues.length}.
          </p>
        )}
      </div>
    </div>
  );
}
