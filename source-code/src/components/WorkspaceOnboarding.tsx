import { FactoryAboutFields, emptyDetails, trimDetails } from "./FactoryAbout";
import { useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/auth";
import { validateFactoryProfile } from "../domain/factories";
import { Field, Note, Panel } from "./ui";
import { Brand } from "./AuthForms";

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
    saved === "owner" || saved === "join" ? saved : "wait",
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
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || intent === "wait") return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (intent === "owner") {
        const id = "firm-" + user.id.replaceAll("-", "");
        const profile = validateFactoryProfile({
          schemaVersion: 1,
          id,
          ...trimDetails(details),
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
            scrapRate: 0,
            machines: ["Подготовка", "Обработка"].map((station, index) => ({
              id: "station-" + (index + 1),
              name: station,
              rate: 10,
              buffer: index === 0 ? 10 : 0,
              mtbfMinutes: 0,
              repairMinutes: 5,
              visual: "generic",
            })),
          },
          assumptions:
            "Начални примерни настройки. Настройте машините и качете собствените данни.",
        });
        const result = await supabase.rpc("create_owned_workspace", {
          p_profile: profile,
        });
        if (result.error) throw result.error;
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
  return (
    <main className="workspace-onboarding">
      <Brand />
      <Panel title="Вашето фирмено пространство">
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
              <option value="wait">Чакам покана от администратор</option>
              <option value="join">
                Изпращам заявка до съществуваща фабрика
              </option>
              <option value="owner">
                Създавам фирма като администратор / собственик
              </option>
            </select>
          </Field>
          {intent === "owner" && (
            <FactoryAboutFields draft={details} onChange={setDetails} />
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
              Дайте имейла на профила си на администратора на фирмата, за да ви
              добави към екипа.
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
    </main>
  );
}
