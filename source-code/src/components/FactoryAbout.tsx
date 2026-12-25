import { Collapsible } from "./ManualEntry";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { RefreshCw } from "lucide-react";
import type { FactoryProfile } from "../domain/factories";
import { uiText } from "../i18n/translate";
import { supabase } from "../lib/auth";
import type { Business } from "../lib/businesses";
import { useDraft } from "../lib/draft";
import { Field, Note, Panel } from "./ui";

export type About = NonNullable<FactoryProfile["about"]>;
export type Details = Pick<
  FactoryProfile,
  "name" | "product" | "sector" | "lineName"
> & { about: About };
/** Label, placeholder, maximum length and a short explanation of each field. */
const examples = {
  name: ["Име на фирмата", "Пример: VercelOOD", 200, ""],
  sector: ["Отрасъл", "Пример: Производство на пластмасови изделия", 100, ""],
  product: ["Основен продукт", "Пример: Пластмасови корпуси", 100, ""],
  lineName: [
    "Име на линията",
    "Пример: Линия за формоване",
    100,
    "Как наричате производствената линия, която ще симулирате. Показва се в заглавието на симулатора.",
  ],
  unit: [
    "Мерна единица",
    "Пример: бр.",
    40,
    "В какво броите продукцията: бр., кг, м или палети. Показва се до данните в обзора.",
  ],
  description: [
    "Кратко описание",
    "Пример: Произвеждаме корпуси за електронни изделия.",
    800,
    "Едно-две изречения какво произвежда фабриката. Вижда се от екипа.",
  ],
  goal: [
    "Какво искаме да подобрим?",
    "Пример: По-малко престои при смяна на матрица.",
    300,
    "Основният проблем, който искате да решите с FactoryMind.",
  ],
  quality: [
    "Как разпознаваме годно изделие?",
    "Пример: Без пукнатини и с размери в зададения допуск.",
    300,
    "Кога едно изделие се брои за годно. Помага на екипа да тълкува брака.",
  ],
  notes: [
    "Производствени бележки",
    "Пример: Проверяваме размерите след охлаждане.",
    800,
    "Всичко полезно за колегите: проверки, смени, особености на линията.",
  ],
} as const;
type Key = keyof typeof examples;
const primary = ["name", "sector", "product", "lineName"] as const;
/** The two a new company must type; the others have a usable default. */
const first = new Set<Key>(["name", "product"]);
/** The database requires these; everything else is optional context for the team. */
const required = new Set<Key>(primary);
const optional = ["unit", "description", "goal", "quality", "notes"] as const;
const longText = new Set<Key>(["description", "goal", "quality", "notes"]);
export const emptyDetails: Details = {
  name: "",
  product: "",
  sector: "",
  lineName: "",
  about: { description: "", unit: "", goal: "", quality: "", notes: "" },
};
function value(d: Details, key: Key) {
  return key in d
    ? d[key as keyof Omit<Details, "about">]
    : d.about[key as keyof About];
}
export function FactoryAboutFields({
  draft,
  onChange,
  lockName = false,
  foldOptional = false,
}: {
  draft: Details;
  onChange: (d: Details) => void;
  lockName?: boolean;
  /** A new company sees only what it must fill in; the rest opens on demand; the sector and the line get a value by themselves. */
  foldOptional?: boolean;
}) {
  const asked = primary.filter((key) => !foldOptional || first.has(key)),
    later: Key[] = foldOptional
      ? ["sector", "lineName", ...optional]
      : [...optional];
  function field(key: Key) {
    const [label, placeholder, maxLength, hint] = examples[key];
    const props = {
      placeholder,
      maxLength,
      required: required.has(key) && !later.includes(key),
      value: value(draft, key),
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => {
        const input = e.target.value;
        onChange(
          primary.some((item) => item === key)
            ? { ...draft, [key]: input }
            : { ...draft, about: { ...draft.about, [key]: input } },
        );
      },
    };
    return (
      <div className={longText.has(key) ? "about-field wide" : "about-field"} key={key}>
        <Field label={label} hint={hint || undefined}>
          {longText.has(key) ? (
            <textarea {...props} rows={3} />
          ) : (
            <input {...props} readOnly={key === "name" && lockName} />
          )}
        </Field>
      </div>
    );
  }
  return (
    <div className="factory-about-fields">
      <fieldset className="about-group">
        <legend>Основни данни</legend>
        <div className="about-grid">{asked.map(field)}</div>
      </fieldset>
      {foldOptional ? (
        <Collapsible
          title="Допълнително · по желание"
          count={later.length}
          hint="Може да ги попълните и по-късно от „Настройки → Фабрика“."
        >
          <div className="about-grid">{later.map(field)}</div>
        </Collapsible>
      ) : (
        <fieldset className="about-group">
          <legend>
            Допълнително <span className="badge">по желание</span>
          </legend>
          <div className="about-grid">{later.map(field)}</div>
        </fieldset>
      )}
    </div>
  );
}
export function detailsFromProfile(p: FactoryProfile): Details {
  return {
    name: p.name,
    product: p.product === "Неуточнен продукт" ? "" : p.product,
    sector: p.sector === "Производство" && !p.about ? "" : p.sector,
    lineName: p.lineName,
    about: { ...emptyDetails.about, ...p.about },
  };
}
export function trimDetails(d: Details): Details {
  return {
    name: d.name.trim(),
    product: d.product.trim(),
    sector: d.sector.trim(),
    lineName: d.lineName.trim(),
    about: {
      description: d.about.description.trim(),
      unit: d.about.unit.trim(),
      goal: d.about.goal.trim(),
      quality: d.about.quality.trim(),
      notes: d.about.notes.trim(),
    },
  };
}
type Proposal = {
  id: string;
  status: "pending" | "approved" | "declined";
  proposed: Details;
};
export function FactoryAbout({
  business,
  person,
  onSync,
}: {
  business: Business;
  person?: string;
  /** Brings in the saved profile without closing the other open forms. */
  onSync: () => Promise<void>;
}) {
  const current = useMemo(
    () => detailsFromProfile(business.profile),
    [business.profile],
  );
  // What an editor sends waits for approval, so only an administrator's own work is kept for later.
  const [draft, setDraft] = useDraft(
    current,
    business.role === "administrator" ? `about:${person}:${business.id}` : "",
  );
  const [rows, setRows] = useState<Proposal[]>(),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const admin = business.role === "administrator",
    editor = business.role === "editor";
  async function load() {
    if (!supabase || business.storage !== "cloud" || (!admin && !editor))
      return;
    const result = await supabase
      .from("factory_profile_proposals")
      .select("id,status,proposed")
      .eq("workspace_id", business.id)
      .order("created_at", { ascending: false })
      .limit(30);
    if (result.error) setError(result.error.message);
    else setRows(result.data as Proposal[]);
  }
  useEffect(() => {
    void load();
  }, [business.id, admin, editor]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!supabase || busy) return;
    const details = trimDetails(draft);
    if ([...required].some((key) => !value(details, key))) {
      setError("Попълнете основните полета.");
      return;
    }
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const result = await supabase.rpc("submit_factory_profile", {
        p_workspace: business.id,
        p_details: details,
        p_revision: business.revision,
      });
      if (result.error) throw result.error;
      if (result.data === "pending") {
        setMessage("Предложението чака одобрение от администратор.");
        await load();
      } else {
        await onSync();
        setMessage("Профилът на фабриката е запазен.");
      }
    } catch (e) {
      if ((e as { code?: string }).code === "40001") await onSync();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function review(id: string, approve: boolean) {
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await supabase.rpc("review_factory_profile", {
        p_workspace: business.id,
        p_proposal: id,
        p_approve: approve,
      });
      if (result.error) throw result.error;
      if (approve) await onSync();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel id="factory-about" title="За фабриката">
      {business.storage === "cloud" && (admin || editor) ? (
        <>
          <form onSubmit={save}>
            <FactoryAboutFields
              draft={draft}
              onChange={setDraft}
              lockName={!admin}
            />
            <button className="button primary" disabled={busy}>
              {admin ? "Запази профила на фабриката" : "Изпрати за одобрение"}
            </button>
          </form>
          <div className="factory-about-proposals">
            <header>
              <h3>{admin ? "Предложения от екипа" : "Моите предложения"}</h3>
              <button
                type="button"
                className="icon-button"
                aria-label="Обнови предложенията"
                title={uiText("Обнови предложенията")}
                onClick={() => void load()}
              >
                <RefreshCw size={17} />
              </button>
            </header>
            {rows && !rows.length && (
              <p className="muted">
                {admin
                  ? "Няма предложения. Промените на редакторите чакат тук вашето одобрение."
                  : "Още не сте изпращали предложение."}
              </p>
            )}
            {rows?.map((row) => (
              <details key={row.id} open={admin && row.status === "pending"}>
                <summary>
                  {row.status === "pending"
                    ? "Чака одобрение"
                    : row.status === "approved"
                      ? "Одобрено"
                      : "Отказано"}{" "}
                  · {row.proposed.product}
                </summary>
                <dl>
                  {(Object.keys(examples) as Key[])
                    .filter(
                      (key) =>
                        row.status !== "pending" ||
                        value(row.proposed, key) !== value(current, key),
                    )
                    .map((key) => (
                      <div key={key}>
                        <dt>{examples[key][0]}</dt>
                        {row.status === "pending" && value(current, key) && (
                          <dd>
                            <del>{value(current, key)}</del>
                          </dd>
                        )}
                        <dd>{value(row.proposed, key) || "—"}</dd>
                      </div>
                    ))}
                </dl>
                {admin && row.status === "pending" && (
                  <div className="action-row">
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() => void review(row.id, true)}
                    >
                      Одобри
                    </button>
                    <button
                      className="button subtle"
                      disabled={busy}
                      onClick={() => void review(row.id, false)}
                    >
                      Откажи
                    </button>
                  </div>
                )}
              </details>
            ))}
          </div>
        </>
      ) : (
        <p>
          {business.profile.about?.description ||
            "Описание на фабриката още няма."}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
    </Panel>
  );
}
