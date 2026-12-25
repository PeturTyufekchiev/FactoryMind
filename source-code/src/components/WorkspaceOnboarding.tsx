import { FactoryAboutFields, emptyDetails, trimDetails } from "./FactoryAbout";
import { celebrate } from "../lib/motion";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/auth";
import { validateFactoryProfile } from "../domain/factories";
import { Field, Note, Panel } from "./ui";
import { Brand, FACTORY_CODE } from "./AuthForms";
import { DangerZone } from "./DangerZone";
import { CONTACT_EMAIL } from "./AboutPage";
import { Check, Clock3 } from "lucide-react";
import { fetchMyApplication, type CompanyApplication } from "../lib/platform";
import { uiLocale } from "../i18n/translate";
import { exampleStations } from "../domain/example-line";
import { isBlankPeriod, newPeriods } from "../domain/manual-entry";
import { AUTO_DRAFT, keepTyped, readDrafts } from "../lib/shift-drafts";
import { ManualEntry } from "./ManualEntry";
import { Unfold } from "./Unfold";

/** Shifts typed while the company waits: the same draft the data page opens once it is approved. */
function ShiftsMeanwhile({ owner, workspace }: { owner: string; workspace: string }) {
  const [periods, setPeriods] = useState(
      () =>
        readDrafts(owner, workspace).find((d) => d.id === AUTO_DRAFT)?.periods ??
        newPeriods(),
    ),
    [kept, setKept] = useState(true);
  return (
    <Panel title="Не чакайте: въведете смените си още сега">
      <p className="muted">
        След одобрението те са готови в „Смени“ и се добавят с едно
        натискане.
      </p>
      <ManualEntry
        shifts={periods.before.shifts}
        stops={periods.before.stops}
        product=""
        onChange={(shifts, stops) => {
          const next = { ...periods, before: { shifts, stops } };
          setPeriods(next);
          setKept(
            keepTyped(owner, workspace, next) || isBlankPeriod(next.before),
          );
        }}
      />
      {kept ? (
        <p className="micro muted waiting-kept">
          Въведеното се пази само в този браузър.
        </p>
      ) : (
        <Note tone="warning">
          Този браузър не пази въведеното. Не затваряйте страницата или опитайте
          в друг браузър.
        </Note>
      )}
    </Panel>
  );
}

/** Who was already let in on this visit. Approved but still without access must not reload forever. */
let letIn = "";

export function WorkspaceOnboarding({
  user,
  notice,
  reload,
  logout,
}: {
  user: User;
  /** Why the company that was open a moment ago is gone. */
  notice?: string;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
}) {
  const saved = user.user_metadata?.workspace_intent;
  const [intent, setIntent] = useState(
    saved === "join" || saved === "wait" ? saved : "owner",
  );
  const [details, setDetails] = useState(() => ({
    ...emptyDetails,
    name:
      typeof user.user_metadata?.workspace_name === "string"
        ? user.user_metadata.workspace_name
        : "",
  }));
  const [code, setCode] = useState(
    typeof user.user_metadata?.workspace_code === "string"
      ? user.user_metadata.workspace_code
      : "",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [application, setApplication] = useState<CompanyApplication | null>(
    null,
  );
  async function loadApplication() {
    if (!supabase) return;
    try {
      const current = await fetchMyApplication();
      setApplication(current);
      if (current && current.status !== "pending") setIntent("owner");
      return !current;
    } catch {
      setApplication(null);
      // Without this a company that waits for approval would look like none was sent.
      setError("Не успяхме да проверим имате ли подадена заявка. Обновете страницата.");
    }
  }
  /** The server gives the same answer however many times it is asked. */
  async function askToJoin(byHand: boolean) {
    const result = await supabase!.rpc("request_business_join", {
      p_workspace: code.trim(),
    });
    if (result.error) throw result.error;
    if (result.data === "approved" && (byHand || letIn !== user.id)) {
      letIn = user.id;
      return reload();
    }
    setMessage(
      result.data === "approved"
        ? "Заявката ви е одобрена, но в момента нямате достъп до тази фабрика. Обърнете се към администратора ѝ."
        : result.data === "declined"
          ? "Заявката е отказана. Свържете се с администратора за покана."
          : "Заявката е изпратена. Администраторът на фабриката я преглежда в секция „Екип“.",
    );
  }
  useEffect(() => {
    void loadApplication().then((none) => {
      // The code was already given at sign-up: nobody has to send it a second time.
      if (none && saved === "join" && code)
        void askToJoin(false).catch((e) => setError(e.message));
    });
  }, [user.id]);
  /** Only a company that is really there is worth loading: a reload empties the form. */
  async function checkAccess() {
    setError("");
    setMessage("");
    const { data, error } = await supabase!.rpc("my_business_access");
    if (error) setError(error.message);
    else if (data?.length) await reload();
    else setMessage("Още нямате достъп. Въведеното по-горе си стои.");
  }
  const waiting = application?.status === "pending",
    stopped = application?.status === "suspended";
  /** Opens the company as soon as it is approved, without closing what is being typed before that. */
  async function checkApproval() {
    setError("");
    try {
      const current = await fetchMyApplication();
      if (!current) return await reload();
      setApplication(current);
      setMessage("Още чака одобрение.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  // Back in this tab, for example from the approval email: look by itself.
  useEffect(() => {
    if (!waiting) return;
    const check = () => void checkApproval();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [waiting]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || intent === "wait" || (stopped && intent === "owner"))
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (intent === "owner") {
        const id = "firm-" + user.id.replaceAll("-", ""),
          about = trimDetails(details);
        const profile = validateFactoryProfile({
          schemaVersion: 1,
          id,
          ...about,
          sector: about.sector || "Производство",
          lineName: about.lineName || `Линия · ${about.product}`.slice(0, 100),
          productVisual: "part",
          layout: "linear",
          source: {
            kind: "user",
            label: "Все още няма качени данни",
            attribution: "Фирмени данни",
            license: "Посочва се при импорт",
          },
          datasets: {
            before: {
              label: "Основен период",
              oee: "/data/empty-oee.csv",
              downtime: "/data/empty-downtime.csv",
            },
            after: {
              label: "Сравнителен период",
              oee: "/data/empty-oee.csv",
              downtime: "/data/empty-downtime.csv",
            },
          },
          baseline: {
            factoryId: id,
            durationMinutes: 60,
            seed: 42,
            scrapRate: 0.02,
            machines: exampleStations.map((station, index) => ({
              id: "station-" + (index + 1),
              ...station,
              visual: "generic",
            })),
          },
          assumptions:
            "Начални примерни настройки: четири станции, тясно място на сглобяването, редки спирания и 2% брак. Това не са измервания. Настройте машините и качете собствените данни.",
        });
        const result = await supabase.rpc("create_owned_workspace", {
          p_profile: profile,
        });
        if (result.error) throw result.error;
        await loadApplication();
        celebrate();
        await reload();
      } else {
        await askToJoin(true);
      }
    } catch (e) {
      setError((e as { message?: string }).message ?? "Операцията не успя.");
    } finally {
      setBusy(false);
    }
  }
  if (application && waiting)
    return (
      <main className="workspace-onboarding">
        <Brand />
        <Panel title="Фирмата ви чака одобрение">
          <p>
            <strong>{application.name}</strong> е при нас. Няма какво повече да
            правите.
          </p>
          <ol className="approval-path">
            <li className="done">
              <span aria-hidden="true">
                <Check size={16} />
              </span>
              <strong>Изпратена</strong>
              <small>
                {new Date(application.submittedAt).toLocaleString(uiLocale(), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </small>
            </li>
            <li className="now" aria-current="step">
              <span aria-hidden="true">
                <Clock3 size={16} />
              </span>
              <strong>Одобрение</strong>
              <small>Обикновено до 24 часа.</small>
            </li>
            <li>
              <span aria-hidden="true" />
              <strong>Влизате като администратор</strong>
              <small>Страницата се отваря сама, щом се върнете в нея.</small>
            </li>
          </ol>
          <div className="action-row">
            <button
              className="button primary"
              onClick={() => void checkApproval()}
            >
              Провери пак
            </button>
            <button
              className="button subtle"
              onClick={() => void logout().catch((e) => setError(e.message))}
            >
              Изход
            </button>
          </div>
          {message && <p role="status">{message}</p>}
          {error && (
            <div role="alert">
              <Note tone="error">{error}</Note>
            </div>
          )}
        </Panel>
        <ShiftsMeanwhile
          key={application.workspaceId}
          owner={user.id}
          workspace={application.workspaceId}
        />
        <DangerZone email={user.email ?? ""} onLogout={logout} />
      </main>
    );
  const name = user.user_metadata?.display_name,
    choices = [
      {
        id: "owner",
        title: stopped
          ? "Искам отново достъп до моята фирма"
          : "Създавам нова фирма",
        hint: stopped
          ? "Данните ѝ са запазени."
          : "Две полета са задължителни. Ставате неин администратор.",
      },
      {
        id: "join",
        title: "Изпращам заявка до съществуваща фабрика",
        hint: "Имате код от администратора ѝ.",
      },
      {
        id: "wait",
        title: "Чакам покана от администратор",
        hint: "Колега вече работи във FactoryMind.",
      },
    ];
  return (
    <main className="workspace-onboarding">
      <Brand />
      <Panel
        title={
          typeof name === "string" && name.trim()
            ? `Здравейте, ${name.trim()}`
            : "Вашето фирмено пространство"
        }
      >
        {application?.status === "rejected" && (
          <Note tone="error">
            Заявката за „{application.name}“ е отказана.
            {application.note && <> Причина: {application.note}</>} Поправете
            данните и я изпратете отново.
          </Note>
        )}
        {application && stopped && (
          <Note tone="warning">
            Достъпът до „{application.name}“ е спрян. {application.note} Машините,
            смените и сервизната история са запазени.
          </Note>
        )}
        {!stopped &&
          (notice ? (
            <Note tone="warning">{notice}</Note>
          ) : (
            <p>Профилът ви още няма достъп до фабрика.</p>
          ))}
        <form onSubmit={submit}>
          <fieldset className="start-choice">
            <legend>Как искате да започнете?</legend>
            {choices.map(({ id, title, hint }) => (
              <div key={id} className={intent === id ? "chosen" : ""}>
                <label>
                  <input
                    type="radio"
                    name="intent"
                    value={id}
                    checked={intent === id}
                    aria-describedby={`start-${id}`}
                    onChange={() => {
                      setIntent(id);
                      setMessage("");
                      setError("");
                    }}
                  />
                  <strong>{title}</strong>
                  <small id={`start-${id}`}>{hint}</small>
                </label>
                <Unfold open={intent === id}>
                  <div className="start-body">
                    {id === "owner" && stopped && (
                      <p>
                        Пишете ни на{" "}
                        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                        Щом възстановим достъпа, влизате направо в нея.
                      </p>
                    )}
                    {id === "owner" && !stopped && (
                      <FactoryAboutFields
                        foldOptional
                        draft={details}
                        onChange={setDetails}
                      />
                    )}
                    {id === "join" && (
                      <Field label="Код от администратора на фабриката">
                        <input
                          required
                          pattern={FACTORY_CODE}
                          title="Кодът има 36 знака с тиретата. Копирайте го целия от писмото или от „Екип“."
                          value={code}
                          onChange={(e) => setCode(e.target.value.trim())}
                        />
                      </Field>
                    )}
                    {id === "wait" ? (
                      <p>
                        Дайте имейла на профила си на администратора на фирмата.
                        Той ще ви покани и ще ви даде код. После изберете
                        „Изпращам заявка до съществуваща фабрика“ и го въведете.
                      </p>
                    ) : id === "owner" && stopped ? null : (
                      <button className="button primary" disabled={busy}>
                        {id === "owner" ? "Създай моята фирма" : "Изпрати заявка"}
                      </button>
                    )}
                  </div>
                </Unfold>
              </div>
            ))}
          </fieldset>
        </form>
        <div className="action-row">
          <button className="button subtle" onClick={() => void checkAccess()}>
            Провери за достъп
          </button>
          <button
            className="button subtle"
            onClick={() => void logout().catch((e) => setError(e.message))}
          >
            Изход
          </button>
        </div>
        {error && (
          <div role="alert">
            <Note tone="error">{error}</Note>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </Panel>
      <DangerZone email={user.email ?? ""} onLogout={logout} />
    </main>
  );
}
