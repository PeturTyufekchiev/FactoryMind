import { FactoryAboutFields, emptyDetails, trimDetails } from "./FactoryAbout";
import { celebrate } from "../lib/motion";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/auth";
import { validateFactoryProfile } from "../domain/factories";
import { Field, Note, Panel } from "./ui";
import { Brand } from "./AuthForms";
import { DangerZone } from "./DangerZone";
import { Clock3 } from "lucide-react";
import { fetchMyApplication, type CompanyApplication } from "../lib/platform";
import { uiLocale } from "../i18n/translate";
import { exampleStations } from "../domain/example-line";
import { isBlankPeriod, newPeriods } from "../domain/manual-entry";
import { AUTO_DRAFT, keepTyped, readDrafts } from "../lib/shift-drafts";
import { ManualEntry } from "./ManualEntry";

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

export function WorkspaceOnboarding({
  user,
  reload,
  logout,
}: {
  user: User;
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
      if (current?.status === "rejected") setIntent("owner");
    } catch {
      setApplication(null);
    }
  }
  useEffect(() => {
    void loadApplication();
  }, [user.id]);
  const waiting = application?.status === "pending";
  /** Opens the company as soon as it is approved, without closing what is being typed before that. */
  async function checkApproval() {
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
    if (!supabase || busy || intent === "wait") return;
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
        const result = await supabase.rpc("request_business_join", {
          p_workspace: code.trim(),
        });
        if (result.error) throw result.error;
        if (result.data === "approved") {
          await reload();
          return;
        }
        setMessage(
          result.data === "declined"
            ? "Заявката е отказана. Свържете се с администратора за покана."
            : "Заявката е изпратена. Администраторът на фабриката я преглежда в секция „Екип“.",
        );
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
          <div className="approval-wait">
            <span className="approval-wait-icon" aria-hidden="true">
              <Clock3 size={26} />
            </span>
            <div>
              <p>
                <strong>{application.name}</strong> е изпратена на{" "}
                {new Date(application.submittedAt).toLocaleString(uiLocale(), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                за одобрение.
              </p>
              <p className="muted">
                Обикновено одобряваме новите фирми до 24 часа. След одобрение
                влизате като администратор на фирмата.
              </p>
            </div>
          </div>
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
          {error && <Note tone="error">{error}</Note>}
        </Panel>
        <ShiftsMeanwhile
          key={application.workspaceId}
          owner={user.id}
          workspace={application.workspaceId}
        />
        <DangerZone email={user.email ?? ""} onLogout={logout} />
      </main>
    );
  return (
    <main className="workspace-onboarding">
      <Brand />
      <Panel title="Вашето фирмено пространство">
        {application?.status === "rejected" && (
          <Note tone="error">
            Заявката за „{application.name}“ е отказана.
            {application.note && <> Причина: {application.note}</>} Поправете
            данните и я изпратете отново.
          </Note>
        )}
        <p>Профилът ви още няма достъп до фабрика.</p>
        <form onSubmit={submit}>
          <Field label="Как искате да започнете?">
            <select
              value={intent}
              onChange={(e) => {
                setIntent(e.target.value);
                setMessage("");
                setError("");
              }}
            >
              <option value="owner">Създавам нова фирма</option>
              <option value="join">
                Изпращам заявка до съществуваща фабрика
              </option>
              <option value="wait">Чакам покана от администратор</option>
            </select>
          </Field>
          {intent === "owner" && (
            <FactoryAboutFields
              foldOptional
              draft={details}
              onChange={setDetails}
            />
          )}
          {intent === "join" && (
            <Field label="Код от администратора на фабриката">
              <input
                required
                pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
          )}
          {intent === "wait" ? (
            <p>
              Дайте имейла на профила си на администратора на фирмата. Той ще
              ви покани и ще ви даде код. После изберете „Изпращам заявка до
              съществуваща фабрика“ и го въведете.
            </p>
          ) : (
            <button className="button primary" disabled={busy}>
              {intent === "owner" ? "Създай моята фирма" : "Изпрати заявка"}
            </button>
          )}
        </form>
        <div className="action-row">
          <button className="button subtle" onClick={() => void reload()}>
            Провери за достъп
          </button>
          <button
            className="button subtle"
            onClick={() => void logout().catch((e) => setError(e.message))}
          >
            Изход
          </button>
        </div>
        {error && <Note tone="error">{error}</Note>}
        {message && <p role="status">{message}</p>}
      </Panel>
      <DangerZone email={user.email ?? ""} onLogout={logout} />
    </main>
  );
}
