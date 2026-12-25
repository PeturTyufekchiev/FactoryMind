import { uiLocale } from "../i18n/translate";
import { useEffect, useState } from "react";
import {
  Anchor,
  ArrowRight,
  Check,
  History,
  Inbox,
  Send,
  X,
} from "lucide-react";
import {
  baselineDifferences,
  baselineFromScenario,
  changesBaseline,
  type BaselineDifference,
} from "../domain/company-baseline";
import type { SimConfig } from "../domain/simulation";
import type {
  BaselineSource,
  CompanyBaseline,
} from "../lib/company-baseline";
import { useDraft } from "../lib/draft";
import { Field, Note, Numeric, Panel, inPercent } from "./ui";

const SOURCE_LABEL: Record<BaselineSource, string> = {
  lab: "от Scenario Lab",
  settings: "ръчно в Настройки",
  proposal: "одобрено предложение",
};

function when(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(uiLocale(), { dateStyle: "medium", timeStyle: "short" });
}

/** Save for administrators, a proposal with a note for editors. */
function useBaselineAction(company: CompanyBaseline, source: "lab" | "settings") {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run(next: SimConfig, note: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (company.canSave) {
        await company.save(next, source);
        setMessage("Базата на фирмата е запазена.");
      } else {
        await company.propose(next, note);
        setMessage("Предложението е изпратено. Администраторът ще го прегледа.");
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    message,
    error,
    run,
    clear: () => setMessage(""),
    fail: (text: string) => {
      setMessage("");
      setError(text);
    },
  };
}

function Differences({ items }: { items: BaselineDifference[] }) {
  if (!items.length) return <span className="muted">Няма променени числа.</span>;
  return (
    <ul className="baseline-diff">
      {items.map((d) => (
        <li key={d.label}>
          <span>{d.label}</span>
          <b>
            {d.from} → {d.to}
          </b>
        </li>
      ))}
    </ul>
  );
}

function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Бележка към администратора (по желание)">
      <input
        maxLength={300}
        value={value}
        placeholder="Напр. измерено през ноемврийските смени"
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** In Scenario Lab: turn the values on screen into the company's baseline. */
export function CompanyBaselinePanel({
  company,
  baseline,
  draft,
}: {
  company: CompanyBaseline;
  baseline: SimConfig;
  draft: SimConfig;
}) {
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const action = useBaselineAction(company, "lab");
  const differs = changesBaseline(baseline, draft);
  const canAct = company.canSave || company.canPropose;

  async function confirm() {
    if (await action.run(baselineFromScenario(baseline, draft), note)) {
      setConfirming(false);
      setNote("");
    }
  }

  return (
    <Panel title="База на фирмата" action={<Anchor size={18} />}>
      <p className="muted">
        Базата е опорната точка на фирмата: симулаторът, сравненията и бутонът
        „Базови допускания“ тръгват от нея. Запазват се само числата (скорост,
        буфер, MTBF, ремонт, продължителност, брак и seed). Подредбата на
        линията и конвейерите остават както са.
      </p>
      {!canAct ? (
        <Note>Само администратор на фирмата може да променя базата.</Note>
      ) : confirming ? (
        <div className="baseline-confirm" role="group" aria-label="Потвърждение">
          <strong>
            {company.canSave
              ? "Да станат ли тези стойности новата база на фирмата?"
              : "Да изпратим ли тези стойности като предложение към администратора?"}
          </strong>
          <Differences items={baselineDifferences(baseline, draft)} />
          {!company.canSave && <NoteField value={note} onChange={setNote} />}
          <div className="button-group">
            <button
              type="button"
              className="button primary"
              disabled={action.busy}
              onClick={() => void confirm()}
            >
              <Check size={15} /> {company.canSave ? "Да, запази" : "Изпрати"}
            </button>
            <button
              type="button"
              className="button subtle"
              disabled={action.busy}
              onClick={() => setConfirming(false)}
            >
              <X size={15} /> Отказ
            </button>
          </div>
        </div>
      ) : (
        <div className="button-group">
          <button
            type="button"
            className="button primary"
            disabled={!differs}
            onClick={() => {
              action.clear();
              setConfirming(true);
            }}
          >
            {company.canSave ? <Anchor size={15} /> : <Send size={15} />}
            {company.canSave
              ? "Запази като база на фирмата"
              : "Предложи като база на фирмата"}
          </button>
          {!differs && (
            <span className="micro muted">
              Стойностите съвпадат с базата. Променете нещо по-долу.
            </span>
          )}
        </div>
      )}
      {action.message && <Note>{action.message}</Note>}
      {action.error && (
        <div role="alert">
          <Note tone="error">{action.error}</Note>
        </div>
      )}
    </Panel>
  );
}

/** In the simulator, after the first finished runs of a company. */
export function BaselineReminder({
  onOpenLab,
  onDismiss,
}: {
  onOpenLab: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="baseline-reminder" role="status">
      <span className="baseline-reminder-icon" aria-hidden="true">
        <Anchor size={18} />
      </span>
      <div>
        <strong>Задайте базата на фирмата</strong>
        <span>
          Ако тези стойности отговарят на нормалната работа на линията,
          запазете ги като опорна точка. Всички следващи сравнения ще тръгват
          от тях. Можете и да ги въведете ръчно в Настройки → Линия.
        </span>
      </div>
      <div className="button-group">
        <button type="button" className="button primary" onClick={onOpenLab}>
          Към Scenario Lab <ArrowRight size={15} />
        </button>
        <button type="button" className="button subtle" onClick={onDismiss}>
          Напомни ми по-късно
        </button>
      </div>
    </div>
  );
}

export const MACHINE_FIELDS = [
  ["rate", "Капацитет · бр./мин.", 0, 1],
  ["buffer", "Буфер · бр.", 1, 1],
  ["mtbfMinutes", "Среден интервал между откази · мин.", 0, 1],
  ["repairMinutes", "Ремонт · мин.", 0, 0.5],
] as const;

/**
 * In Settings → Line: the administrator types the company's baseline
 * numbers directly, an editor sends them as a proposal, everyone else reads.
 */
export function CompanyBaselineForm({
  company,
  person,
  baseline,
}: {
  company: CompanyBaseline;
  person?: string;
  baseline: SimConfig;
}) {
  // A save elsewhere (Scenario Lab, another admin) brings the new numbers in.
  const [draft, setDraft] = useDraft(
    baseline,
    company.canSave ? `baseline:${person}:${company.workspaceId}` : "",
  );
  const [note, setNote] = useState("");
  const action = useBaselineAction(company, "settings");
  const readOnly = !company.canSave && !company.canPropose;
  const differs = changesBaseline(baseline, draft);

  async function submit() {
    let next: SimConfig;
    try {
      next = baselineFromScenario(baseline, draft);
    } catch (e) {
      action.fail((e as Error).message);
      return;
    }
    if (await action.run(next, note)) setNote("");
  }

  return (
    <Panel title="Базови стойности на фирмата" action={<Anchor size={18} />}>
      <p className="muted">
        Опорната точка за симулатора и сравненията. Можете да ги въведете тук
        или да запазите сценарий от Scenario Lab като база.
      </p>
      {readOnly && (
        <Note>Само администратор на фирмата може да променя тези стойности.</Note>
      )}
      {company.canPropose && (
        <Note>
          Промените ви ще отидат като предложение към администратора на
          фирмата.
        </Note>
      )}
      <div className="form-grid">
        <Field label="Планирано време · минути">
          <Numeric
            label="Планирано време"
            value={draft.durationMinutes}
            onChange={(v) => setDraft({ ...draft, durationMinutes: v })}
            min={1}
            max={1440}
            disabled={readOnly}
          />
        </Field>
        <Field label="Брак · %">
          <Numeric
            label="Процент брак"
            value={inPercent(draft.scrapRate)}
            onChange={(v) => setDraft({ ...draft, scrapRate: v / 100 })}
            max={100}
            step={0.1}
            disabled={readOnly}
          />
        </Field>
        <Field label="Seed · повторяемост">
          <Numeric
            label="Seed"
            value={draft.seed}
            onChange={(v) => setDraft({ ...draft, seed: v })}
            max={4294967295}
            disabled={readOnly}
          />
        </Field>
      </div>
      <div className="table-wrap">
        <table className="config-table">
          <thead>
            <tr>
              <th>Етап</th>
              {MACHINE_FIELDS.map(([key, label]) => (
                <th key={key}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.machines.map((m, i) => (
              <tr key={m.id}>
                <td>
                  <span className="machine-number">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {m.name}
                </td>
                {MACHINE_FIELDS.map(([key, name, min, step]) => (
                  <td key={key}>
                    {key === "buffer" && i === draft.machines.length - 1 ? (
                      <span className="muted">Изход на линията</span>
                    ) : (
                      <Numeric
                        label={`${m.name} · ${name}`}
                        value={m[key]}
                        min={min}
                        step={step}
                        disabled={readOnly}
                        onChange={(value) =>
                          setDraft({
                            ...draft,
                            machines: draft.machines.map((machine, j) =>
                              j === i ? { ...machine, [key]: value } : machine,
                            ),
                          })
                        }
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {company.canPropose && differs && (
        <NoteField value={note} onChange={setNote} />
      )}
      {!readOnly && (
        <div className="button-group">
          <button
            type="button"
            className="button primary"
            disabled={action.busy || !differs}
            onClick={() => void submit()}
          >
            {company.canSave ? <Check size={15} /> : <Send size={15} />}
            {company.canSave ? "Запази базата" : "Изпрати предложение"}
          </button>
          <button
            type="button"
            className="button subtle"
            disabled={action.busy || !differs}
            onClick={() => setDraft(baseline)}
          >
            <X size={15} /> Отмени промените
          </button>
        </div>
      )}
      {action.message && <Note>{action.message}</Note>}
      {action.error && (
        <div role="alert">
          <Note tone="error">{action.error}</Note>
        </div>
      )}
    </Panel>
  );
}

/** For administrators: editors' pending proposals, approve or decline. */
export function BaselineProposals({ company }: { company: CompanyBaseline }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => void company.refresh(), []);
  if (company.failed)
    return (
      <Note tone="error">
        Историята и предложенията за базата не се заредиха.{" "}
        <button
          type="button"
          className="text-button"
          onClick={() => void company.refresh()}
        >
          Опитай отново
        </button>
      </Note>
    );
  if (!company.canSave || !company.proposals.length) return null;

  async function decide(id: string, approve: boolean) {
    setBusy(id);
    setError("");
    try {
      await company.review(id, approve);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Panel title="Предложения за базата" action={<Inbox size={18} />}>
      <div className="baseline-list">
        {company.proposals.map((p) => (
          <article key={p.id} className="baseline-item">
            <header>
              <strong>{p.author || "Редактор"}</strong>
              <span className="micro muted">{when(p.createdAt)}</span>
            </header>
            {p.note && <p className="baseline-note">„{p.note}“</p>}
            <Differences items={baselineDifferences(p.original, p.proposed)} />
            <div className="button-group">
              <button
                type="button"
                className="button primary"
                disabled={busy !== null}
                onClick={() => void decide(p.id, true)}
              >
                <Check size={15} /> Одобри
              </button>
              <button
                type="button"
                className="button subtle"
                disabled={busy !== null}
                onClick={() => void decide(p.id, false)}
              >
                <X size={15} /> Откажи
              </button>
            </div>
          </article>
        ))}
      </div>
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
    </Panel>
  );
}

const STATUS_LABEL = {
  pending: "Чака одобрение",
  approved: "Одобрено",
  declined: "Отказано",
} as const;

/** For editors: what became of the numbers they sent. */
export function MyBaselineProposals({ company }: { company: CompanyBaseline }) {
  useEffect(() => void company.refresh(), []);
  if (!company.canPropose || !company.mine.length) return null;
  return (
    <Panel title="Моите предложения за базата" action={<Send size={18} />}>
      <div className="baseline-list">
        {company.mine.map((row, index) => (
          <details key={row.id} className="baseline-item" open={index === 0}>
            <summary>
              <strong>{STATUS_LABEL[row.status]}</strong>
              <span className="muted">{when(row.createdAt)}</span>
            </summary>
            <Differences items={baselineDifferences(row.original, row.proposed)} />
          </details>
        ))}
      </div>
    </Panel>
  );
}

/** Who changed the baseline, when, how, and which numbers moved. */
export function BaselineHistory({ company }: { company: CompanyBaseline }) {
  const [showAll, setShowAll] = useState(false);
  if (!company.history.length) return null;
  const items = showAll ? company.history : company.history.slice(0, 5);
  return (
    <Panel title="История на базата" action={<History size={18} />}>
      <div className="baseline-list">
        {items.map((change, index) => (
          <details key={change.id} className="baseline-item" open={index === 0}>
            <summary>
              <strong>{when(change.createdAt)}</strong>
              <span className="muted">
                {change.changedBy || "Администратор"} · {SOURCE_LABEL[change.source]}
              </span>
            </summary>
            <Differences items={baselineDifferences(change.previous, change.baseline)} />
          </details>
        ))}
      </div>
      {company.history.length > 5 && (
        <button
          type="button"
          className="button subtle"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? "Покажи по-малко" : `Покажи всички (${company.history.length})`}
        </button>
      )}
    </Panel>
  );
}
