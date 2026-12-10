import { MachinePicker } from "./MachineCatalog";
import { Disclosure } from "./Disclosure";
import { uiText } from "../i18n/translate";
import { GridLayoutEditor } from "./GridLayoutEditor";
import { alphabetical } from "../lib/choice-order";
import { useContext } from "react";
import { LocaleContext } from "../i18n/context";
import { ManufacturerReference } from "./ManufacturerReference";
import { MachineManuals } from "./MachineManuals";
import { GenericEquipmentNotice } from "./GenericEquipmentNotice";
import { equipmentMode } from "../domain/equipment";
import { MachineResources } from "./MachineResources";
import { useState, useEffect } from "react";
import {
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  GripVertical,
  LayoutTemplate,
} from "lucide-react";
import type { FactoryProfile } from "../domain/factories";
import {
  syncGridTransport,
  applyLayout,
  layoutOptions,
  machineVisualGroups,
  machineVisualOptions,
  moveMachine,
  normalizeBuffers,
  settingsFromProfile,
  type LayoutSettings,
} from "../domain/layout";
import { createSimulation, type MachineConfig } from "../domain/simulation";
import { FactoryContext } from "../lib/factory-context";
import { can, type Role } from "../lib/auth";
import { FactoryLine } from "./FactoryLine";
import { Field, Note, Panel, Numeric, download } from "./ui";
export function FactoryLayoutEditor({
  profile,
  role,
  onSave,
  onReset,
  cloud = false,
  workspace,
}: {
  workspace?: string;
  profile: FactoryProfile;
  role: Role | null;
  cloud?: boolean;
  onSave: (settings: LayoutSettings) => void | Promise<void>;
  onReset: () => void | Promise<void>;
}) {
  useContext(LocaleContext);
  const [draft, setDraft] = useState(() => settingsFromProfile(profile)),
    [selected, setSelected] = useState(0),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false),
    [dragged, setDragged] = useState<number | null>(null);
  useEffect(() => {
    setDraft(settingsFromProfile(profile));
    setSelected(0);
  }, [profile]);
  const [opened, setOpened] = useState<Record<string, boolean>>(() => ({
    [profile.baseline.machines[0].id]: true,
  }));
  useEffect(() => {
    const id = draft.machines[selected]?.id;
    if (id)
      setOpened((previous) =>
        previous[id] ? previous : { ...previous, [id]: true },
      );
  }, [selected, draft.machines.length]);
  function selectMachine(i: number) {
    setSelected(i);
    setOpened((previous) => ({ ...previous, [draft.machines[i].id]: true }));
  }
  const [visualSearch, setVisualSearch] = useState(""),
    [visualCategory, setVisualCategory] = useState("all");
  const visualGroup: Record<string, string> = machineVisualGroups;
  const visualChoices = machineVisualOptions.filter(
    ([id, label]) =>
      (visualCategory === "all" ||
        (visualGroup[id] ?? "processing") === visualCategory) &&
      uiText(label)
        .toLocaleLowerCase()
        .includes(visualSearch.toLocaleLowerCase()),
  );
  const editable = can(role, "layout");
  const [genericNotice, setGenericNotice] = useState(false);
  function update(next: LayoutSettings) {
    if (next.layout === "grid") {
      try {
        next = {
          ...next,
          machines: syncGridTransport(
            next.machines,
            next.gridMetersPerCell ?? 1,
          ),
        };
      } catch {
        /* Keep invalid fields visible until validation. */
      }
    }
    setDraft(next);
    setMessage("");
    setError("");
  }
  function reorder(from: number, to: number) {
    const next = moveMachine(draft.machines, from, to);
    update({ ...draft, machines: next });
    setSelected(to);
  }
  function patch(index: number, patch: Partial<MachineConfig>) {
    update({
      ...draft,
      machines: draft.machines.map((m, i) =>
        i === index ? { ...m, ...patch } : m,
      ),
    });
  }
  let valid: FactoryProfile | null = null;
  try {
    valid = applyLayout(profile, draft);
  } catch {
    /* Invalid form values stay in the editor, never enter the engine. */
  }
  const preview = valid ?? profile;
  async function save() {
    setSaving(true);
    try {
      const validated = applyLayout(profile, draft);
      await onSave(settingsFromProfile(validated));
      setMessage(
        "Подредбата е запазена. Симулаторът и Scenario Lab използват тази линия.",
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <>
        {genericNotice && (
          <GenericEquipmentNotice onAccept={() => setGenericNotice(false)} />
        )}
      </>
      <Panel
        id="factory-layout"
        title="Подредба на фабриката"
        eyebrow="ВАШАТА ПРОИЗВОДСТВЕНА ЛИНИЯ"
        action={<LayoutTemplate size={19} />}
      >
        <p className="muted">
          Изберете форма на линията, подредете станциите и задайте продукта.
          Номерата показват последователността на обработка.
        </p>
        {!editable && (
          <Note>
            Преглеждате подредбата. Промените се запазват от администратор или
            редактор на фабриката.
          </Note>
        )}
        <fieldset className="layout-controls" disabled={!editable}>
          <legend className="sr-only">
            Настройки на производствената линия
          </legend>
          <div
            className="layout-choices"
            role="group"
            aria-label="Форма на производствената линия"
          >
            {alphabetical(layoutOptions, (o) => o.label).map((option) => (
              <button
                type="button"
                key={option.id}
                className={`layout-choice ${draft.layout === option.id ? "selected" : ""}`}
                aria-pressed={draft.layout === option.id}
                onClick={() => update({ ...draft, layout: option.id })}
              >
                <svg viewBox="0 0 100 46" aria-hidden="true">
                  <path
                    d={
                      option.id === "grid"
                        ? "M12 12H88M12 34H88M12 12V34M50 12V34M88 12V34"
                        : option.id === "linear"
                          ? "M12 23H88"
                          : option.id === "u-shaped"
                            ? "M12 12H88V34H12"
                            : "M50 5V41"
                    }
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeDasharray="5 4"
                  />
                  {(option.id === "grid"
                    ? [
                        [12, 12],
                        [50, 12],
                        [88, 12],
                        [12, 34],
                        [50, 34],
                        [88, 34],
                      ]
                    : option.id === "linear"
                      ? [
                          [12, 23],
                          [50, 23],
                          [88, 23],
                        ]
                      : option.id === "u-shaped"
                        ? [
                            [12, 12],
                            [50, 12],
                            [88, 12],
                            [88, 34],
                            [50, 34],
                            [12, 34],
                          ]
                        : [
                            [50, 5],
                            [50, 23],
                            [50, 41],
                          ]
                  ).map(([x, y], i) => (
                    <rect
                      key={i}
                      x={x - 4}
                      y={y - 4}
                      width="8"
                      height="8"
                      rx="2"
                      fill="currentColor"
                    />
                  ))}
                </svg>
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
          <div className="form-grid">
            <Field label="Име на линията">
              <input
                aria-label="Име на линията"
                readOnly={cloud && role === "editor"}
                maxLength={100}
                value={draft.lineName}
                onChange={(e) => update({ ...draft, lineName: e.target.value })}
              />
            </Field>
            <Field label="Продукт">
              <input
                aria-label="Продукт на линията"
                readOnly={cloud && role === "editor"}
                maxLength={60}
                value={draft.product}
                onChange={(e) => update({ ...draft, product: e.target.value })}
              />
            </Field>
            <Field label="Изображение на продукта">
              <select
                aria-label="Изображение на продукта"
                value={draft.productVisual}
                onChange={(e) =>
                  update({
                    ...draft,
                    productVisual: e.target
                      .value as LayoutSettings["productVisual"],
                  })
                }
              >
                {alphabetical(
                  [
                    ["brick", "Тухла"],
                    ["led-bulb", "LED крушка"],
                    ["part", "Универсален компонент"],
                  ],
                  (o) => o[1],
                ).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </fieldset>
        {draft.layout === "grid" && (
          <GridLayoutEditor
            value={draft}
            selected={selected}
            onSelect={selectMachine}
            onChange={update}
            editable={editable}
          />
        )}
        <div className="layout-preview-head">
          <strong>Предварителен изглед</strong>
          <span className="badge">
            {draft.machines.length} станции · вход → изход
          </span>
        </div>
        <FactoryContext.Provider value={preview}>
          <FactoryLine
            config={preview.baseline}
            state={createSimulation(preview.baseline)}
            selected={selected}
            onSelect={selectMachine}
            preview
          />
        </FactoryContext.Provider>
        {!valid && (
          <Note tone="warning">
            Има невалидни полета. Прегледът показва последната запазена линия;
            поправете полетата преди запис.
          </Note>
        )}
        <div className="layout-editor-heading">
          <h3>Ред на машините</h3>
          <div className="button-group">
            <button
              className="text-button"
              onClick={() =>
                setOpened(
                  Object.fromEntries(draft.machines.map((m) => [m.id, true])),
                )
              }
            >
              Разгъни всички
            </button>
            <button className="text-button" onClick={() => setOpened({})}>
              Свий всички
            </button>
          </div>
        </div>

        <div className="form-grid two">
          <Field label="Търсене на изображение">
            <input
              aria-label="Търсене на изображение"
              value={visualSearch}
              onChange={(e) => setVisualSearch(e.target.value)}
            />
          </Field>
          <Field label="Категория на изображението">
            <select
              aria-label="Категория на изображението"
              value={visualCategory}
              onChange={(e) => setVisualCategory(e.target.value)}
            >
              {alphabetical(
                [
                  ["all", "Всички категории"],
                  ["processing", "Обработка"],
                  ["transport", "Транспорт и опаковане"],
                  ["storage", "Съхранение"],
                  ["control", "Контрол"],
                  ["utilities", "Спомагателно оборудване"],
                ],
                (o) => o[1],
              ).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <ol className="machine-editor-list" aria-label="Подредба на машините">
          {draft.machines.map((m, i) => (
            <li
              key={m.id}
              data-testid="machine-editor-row"
              className={`machine-folder-row ${selected === i ? "selected" : ""} ${dragged === i ? "dragging" : ""}`}
              onDragOver={(e) => {
                if (editable && dragged !== null) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (editable && dragged !== null) reorder(dragged, i);
                setDragged(null);
              }}
            >
              <button
                type="button"
                className="machine-drag icon-button"
                disabled={!editable}
                draggable={editable}
                aria-label={`Премести ${m.name} чрез плъзгане`}
                onDragStart={(e) => {
                  setDragged(i);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(i));
                }}
                onDragEnd={() => setDragged(null)}
              >
                <GripVertical size={16} />
              </button>
              <button
                type="button"
                className="machine-order"
                aria-label={`Избери станция ${i + 1}`}
                onClick={() => selectMachine(i)}
              >
                {String(i + 1).padStart(2, "0")}
              </button>
              <Disclosure
                title={`${String(i + 1).padStart(2, "0")} · ${m.name}`}
                open={!!opened[m.id]}
                onToggle={() =>
                  setOpened((previous) => ({
                    ...previous,
                    [m.id]: !previous[m.id],
                  }))
                }
              >
                <div className="machine-field-row">
                  <Field label="Машина">
                    <input
                      aria-label={`Име на машина ${i + 1}`}
                      value={m.name}
                      disabled={!editable}
                      maxLength={60}
                      onChange={(e) => patch(i, { name: e.target.value })}
                    />
                  </Field>
                  <Field label="Изображение">
                    <select
                      aria-label={`Изображение на машина ${i + 1}`}
                      disabled={!editable}
                      value={m.visual ?? "generic"}
                      onChange={(e) =>
                        patch(i, {
                          visual: e.target.value as MachineConfig["visual"],
                        })
                      }
                    >
                      {alphabetical(
                        machineVisualOptions.filter(
                          (item) =>
                            item[0] === (m.visual ?? "generic") ||
                            visualChoices.some((v) => v[0] === item[0]),
                        ),
                        (item) => item[1],
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <MachinePicker
                      label={`Каталог за машина ${i + 1}`}
                      machineName={m.name}
                      disabled={!editable}
                      value={m.visual ?? "generic"}
                      onChange={(visual) => patch(i, { visual })}
                    />
                  </Field>
                  <Field label="Буфер след машината · бр.">
                    {i === draft.machines.length - 1 ? (
                      <span className="output-buffer">Изход</span>
                    ) : (
                      <Numeric
                        disabled={!editable}
                        label={`Буфер след машина ${i + 1}`}
                        value={m.buffer}
                        min={1}
                        max={100000}
                        onChange={(buffer) => {
                          if (editable) patch(i, { buffer });
                        }}
                      />
                    )}
                  </Field>
                </div>
                <div className="machine-identification">
                  <h3>Модел и техническа документация</h3>
                  <Field label="Вариант на машината">
                    <select
                      aria-label={`Вариант на машина ${i + 1}`}
                      disabled={!editable}
                      value={equipmentMode(m)}
                      onChange={(e) => {
                        patch(i, {
                          equipmentMode: e.target.value as "generic" | "exact",
                        });
                        if (e.target.value === "generic")
                          setGenericNotice(true);
                      }}
                    >
                      <option value="generic">Базова машина</option>
                      <option value="exact">Точен модел</option>
                    </select>
                  </Field>
                  <Field label="Производител">
                    <input
                      aria-label={`Производител на машина ${i + 1}`}
                      disabled={!editable}
                      maxLength={100}
                      value={m.manufacturer ?? ""}
                      onChange={(e) =>
                        patch(i, { manufacturer: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Точен модел">
                    <input
                      aria-label={`Модел на машина ${i + 1}`}
                      disabled={!editable}
                      maxLength={100}
                      value={m.model ?? ""}
                      onChange={(e) => patch(i, { model: e.target.value })}
                    />
                  </Field>
                  <MachineManuals
                    workspace={workspace}
                    machine={m.id}
                    editable={editable}
                    manufacturer={m.manufacturer ?? ""}
                    model={m.model ?? ""}
                  />
                  <ManufacturerReference
                    manufacturer={m.manufacturer ?? ""}
                    model={m.model ?? ""}
                  />
                  <MachineResources
                    manufacturer={m.manufacturer ?? ""}
                    model={m.model ?? ""}
                  />
                </div>
              </Disclosure>
              <div className="machine-order-actions">
                <button
                  className="icon-button"
                  disabled={!editable || i === 0}
                  aria-label={`Премести ${m.name} по-рано`}
                  onClick={() => reorder(i, i - 1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  className="icon-button"
                  disabled={!editable || i === draft.machines.length - 1}
                  aria-label={`Премести ${m.name} по-късно`}
                  onClick={() => reorder(i, i + 1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  className="icon-button"
                  disabled={!editable || draft.machines.length <= 2}
                  aria-label={`Премахни ${m.name}`}
                  onClick={() => {
                    update({
                      ...draft,
                      machines: normalizeBuffers(
                        draft.machines.filter((_, j) => i !== j),
                      ),
                    });
                    setSelected(0);
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ol>
        {editable && (
          <button
            className="button subtle"
            disabled={draft.machines.length >= 20}
            onClick={() => {
              update({
                ...draft,
                machines: normalizeBuffers([
                  ...draft.machines,
                  {
                    id: `station-${crypto.randomUUID().slice(0, 8)}`,
                    name: "Нова машина",
                    visual: "generic",
                    rate: 10,
                    buffer: 0,
                    mtbfMinutes: 0,
                    repairMinutes: 5,
                  },
                ]),
              });
              setSelected(draft.machines.length);
            }}
          >
            <Plus size={15} /> Добави машина
          </button>
        )}
        <Panel title="Ленти и транспорт между машините">
          <Note>
            Дължина 0 запазва досегашното предаване без транспортно закъснение.
            При положителна дължина времето е дължина ÷ скорост, закръглено
            нагоре до секунда. Буферът включва чакащите и пътуващите изделия.
            Скоростта и разстоянията са ваши допускания. Лентите продължават да
            пренасят вече подадените изделия при престой на машина.
          </Note>
          {draft.machines.slice(0, -1).map((m, i) => {
            const t = m.transport ?? {
              lengthMeters: 0,
              speedMetersPerMinute: 30,
              distanceMode: "manual" as const,
            };
            return (
              <div className="transport-link-editor" key={m.id}>
                <strong>
                  {i + 1}. {m.name} → {draft.machines[i + 1].name}
                </strong>
                <div className="form-grid">
                  {draft.layout === "grid" && (
                    <Field label="Определяне на дължината">
                      <select
                        aria-label={`Режим на лента ${i + 1}`}
                        disabled={!editable}
                        value={t.distanceMode ?? "grid"}
                        onChange={(e) =>
                          patch(i, {
                            transport: {
                              ...t,
                              distanceMode: e.target.value as "grid" | "manual",
                            },
                          })
                        }
                      >
                        <option value="grid">От позициите в грида</option>
                        <option value="manual">Ръчна дължина</option>
                      </select>
                    </Field>
                  )}
                  <Field label="Дължина на лентата · м">
                    <Numeric
                      label={`Дължина на лента ${i + 1}`}
                      value={t.lengthMeters}
                      disabled={
                        !editable ||
                        (draft.layout === "grid" && t.distanceMode !== "manual")
                      }
                      min={0}
                      max={1000}
                      step={0.1}
                      onChange={(v) =>
                        patch(i, { transport: { ...t, lengthMeters: v } })
                      }
                    />
                  </Field>
                  <Field label="Скорост на лентата · м/мин.">
                    <Numeric
                      label={`Скорост на лента ${i + 1}`}
                      value={t.speedMetersPerMinute}
                      disabled={!editable}
                      min={1}
                      max={600}
                      step={1}
                      onChange={(v) =>
                        patch(i, {
                          transport: { ...t, speedMetersPerMinute: v },
                        })
                      }
                    />
                  </Field>
                </div>
                <p className="micro muted">
                  Транспортно време:{" "}
                  {Number.isFinite(t.lengthMeters) && t.speedMetersPerMinute > 0
                    ? Math.ceil((t.lengthMeters / t.speedMetersPerMinute) * 60)
                    : "—"}{" "}
                  сек. · капацитет: {m.buffer} бр.
                </p>
              </div>
            );
          })}
        </Panel>
        <p className="micro muted">
          Редът променя и потока в симулацията. Буферът е след съответната
          машина; последният е изход. При преместване на изходна машина навътре
          се предлага буфер 10 бр. Нова машина започва с допускане 10 бр./мин. и
          без случайни откази. Настройте капацитетите и ремонтите в Scenario
          Lab.
        </p>
        <div className="layout-save-bar">
          <span className="micro muted">
            {cloud
              ? "Запазва се за екипа на тази фабрика в облака."
              : "Запазва се за този профил в този браузър."}
          </span>
          <div className="button-group">
            <button
              className="button subtle"
              onClick={() => {
                setDraft(settingsFromProfile(profile));
                setSelected(0);
                setError("");
                setMessage("Незаписаните промени са отменени.");
              }}
            >
              Отмени промените
            </button>
            {editable && (
              <>
                <button
                  className="button subtle"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onReset();
                      setMessage("Възстановена е първоначалната подредба.");
                      setError("");
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <RotateCcw size={15} /> Възстанови подредбата
                </button>
                <button
                  className="button primary"
                  disabled={saving}
                  onClick={() => void save()}
                >
                  <Save size={15} /> Запази подредбата
                </button>
              </>
            )}
          </div>
        </div>
        {message && (
          <div role="status">
            <Note>{message}</Note>
          </div>
        )}
        {error && (
          <div role="alert">
            <Note tone="error">{error}</Note>
          </div>
        )}
        <button
          className="text-button"
          disabled={!valid}
          onClick={() => {
            if (valid)
              download(
                `factory.${profile.id}.json`,
                JSON.stringify(valid, null, 2),
              );
          }}
        >
          Изтегли конфигурацията с тази подредба · JSON
        </button>
      </Panel>
    </>
  );
}
