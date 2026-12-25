import { useEffect, useRef, useState } from "react";
import { Mail, Plus, RefreshCw } from "lucide-react";
import { roleRank } from "../domain/roles";
import { uiText } from "../i18n/translate";
import { supabase, roleLabels, type Role } from "../lib/auth";
import type { Business } from "../lib/businesses";
import { expandInto } from "../lib/motion";
import { plainMessage } from "../lib/server-messages";
import {
  AccessRing,
  CopyButton,
  InviteDialog,
  MemberDialog,
} from "./MemberDialog";
import { MemberPhoto } from "./ProfilePhoto";
import { Panel, Note } from "./ui";

/** Rules of the database that a person can run into here, in plain words. */
const refusals: Record<string, string> = {
  "Cannot change own role or the workspace owner":
    "Вашата роля и ролята на собственика не се сменят оттук.",
  "Cannot remove yourself or the workspace owner":
    "Собственикът и вашият собствен профил не се премахват оттук.",
  "Portfolio roles are managed separately":
    "Този човек има достъп до всички фабрики на собственика. Достъпът му не се променя оттук.",
};
const nameOf = (m: { display_name: string }) => m.display_name || "Член на екипа";

/** What the administrator sends: the shortest way in for someone without an account. */
function invitation(business: Business, email: string) {
  return [
    `${uiText("Покана за FactoryMind")}: ${business.profile.name}`,
    `1. ${uiText("Отворете")} ${window.location.origin}`,
    `2. ${uiText("Натиснете „Създай акаунт“ и изберете „Кандидатствам към фирма“.")} ${uiText("Ако вече имате акаунт, само влезте.")}`,
    `3. ${uiText("Въведете кода на фабриката")}: ${business.id}`,
    `4. ${uiText("Регистрирайте се с този имейл")}: ${email}`,
  ].join("\n");
}

export function BusinessTeam({
  business,
  userId,
}: {
  business: Business;
  userId?: string;
}) {
  const [requests, setRequests] = useState<
    { user_id: string; display_name: string; email: string }[]
  >([]);
  async function loadRequests() {
    if (!supabase || business.storage !== "cloud") return;
    const result = await supabase.rpc("list_business_join_requests", {
      p_workspace: business.id,
    });
    if (result.error) setError("Екипът не се зареди.");
    else setRequests(result.data ?? []);
  }
  async function change(
    action: "role" | "approve" | "decline",
    id: string,
    next?: Role,
  ) {
    if (!supabase || busy) return false;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const args = { p_workspace: business.id, p_user: id };
      const result =
        action === "role"
          ? await supabase.rpc("set_business_member_role", {
              ...args,
              p_role: next,
            })
          : await supabase.rpc("review_business_join_request", {
              ...args,
              p_approve: action === "approve",
            });
      if (result.error) throw result.error;
      setMessage(
        action === "role" ? "Ролята е обновена." : "Заявката е обработена.",
      );
      await Promise.all([load(), loadRequests()]);
      return true;
    } catch (e) {
      const text = (e as { message: string }).message;
      // Someone else may have dealt with it: what is on the screen is then old.
      await Promise.all([load(), loadRequests()]);
      setError(refusals[text] ?? text);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const [members, setMembers] = useState<
      { user_id: string; display_name: string; role: Role }[]
    >([]),
    [photos, setPhotos] = useState<Record<string, string>>({}),
    [openId, setOpenId] = useState(""),
    // "new" is the empty form; an invite shows the text to send.
    [invite, setInvite] = useState<"new" | { email: string; role: Role }>(),
    [owner, setOwner] = useState(""),
    [pending, setPending] = useState<{ email: string; role: Role }[]>([]),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false);
  const removed = useRef(false);
  async function load() {
    if (!supabase || business.storage !== "cloud") return;
    const [m, p, w] = await Promise.all([
      supabase.rpc("list_business_members", { p_workspace: business.id }),
      supabase
        .from("business_invites")
        .select("email,role")
        .eq("workspace_id", business.id),
      supabase.from("business_workspaces").select("owner_id").eq("id", business.id),
    ]);
    setOwner(w.data?.[0]?.owner_id ?? "");
    if (m.error || p.error) setError("Екипът не се зареди.");
    else {
      setMembers(m.data ?? []);
      setPending(p.data ?? []);
    }
    setLoaded(true);
    return m.data?.length as number | undefined;
  }
  async function loadPhotos() {
    if (!supabase || business.storage !== "cloud") return;
    const { data } = await supabase.rpc("list_business_member_photos", {
      p_workspace: business.id,
    });
    setPhotos(
      Object.fromEntries(
        ((data ?? []) as { user_id: string; photo: string }[]).map((p) => [
          p.user_id,
          p.photo,
        ]),
      ),
    );
  }
  /** Messages are shared, so each window starts without the previous one's. */
  function clear() {
    setError("");
    setMessage("");
  }
  function openMember(id: string, circle: HTMLElement) {
    clear();
    expandInto(
      "team-member",
      () => setOpenId(id),
      circle.querySelector<HTMLElement>(".access-ring")!,
    );
  }
  function openInvite(next: typeof invite) {
    clear();
    setInvite(next);
  }
  const opened = members.find((m) => m.user_id === openId);
  useEffect(() => {
    setOpenId("");
    setInvite(undefined);
    void load();
    void loadRequests();
    void loadPhotos();
  }, [business.id]);
  async function add(email: string, role: Role) {
    if (!supabase || busy) return false;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.rpc("add_business_member", {
        p_workspace: business.id,
        p_email: email,
        p_role: role,
      });
      if (error) throw Error(error.message);
      const added = data !== "pending_registration";
      if (!added) setInvite({ email, role });
      const people = await load();
      // The server leaves the role of someone who is already in as it is.
      if (added)
        setMessage(
          people === members.length
            ? "Този човек вече е в екипа и ролята му не е променена. Сменете я от неговия кръг."
            : "Потребителят е добавен към фабриката.",
        );
      return added;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  /** The list is read again once the window has closed, so the window does not vanish with the person. */
  async function remove(id: string) {
    if (!supabase || busy) return false;
    setBusy(true);
    clear();
    const { error } = await supabase.rpc("remove_business_member", {
      p_workspace: business.id,
      p_user: id,
    });
    setBusy(false);
    if (error) setError(refusals[error.message] ?? plainMessage(error.message));
    else {
      removed.current = true;
      setMessage("Човекът вече няма достъп до фабриката.");
    }
    return !error;
  }
  async function cancelInvite(email: string) {
    if (!supabase || busy) return false;
    setBusy(true);
    clear();
    const { error } = await supabase.rpc("cancel_business_invite", {
      p_workspace: business.id,
      p_email: email,
    });
    await load();
    setBusy(false);
    if (error) setError(plainMessage(error.message));
    else setMessage("Поканата е отменена.");
    return !error;
  }
  const people = [...members].sort(
    (a, b) =>
      roleRank(b.role) - roleRank(a.role) || nameOf(a).localeCompare(nameOf(b)),
  );
  return (
    <Panel
      title="Екип на фабриката"
      className="team-panel"
      action={
        business.storage === "cloud" && (
          <button
            type="button"
            className="icon-button"
            aria-label="Обнови екипа и заявките"
            title={uiText("Обнови екипа и заявките")}
            onClick={() => {
              clear();
              void Promise.all([load(), loadRequests(), loadPhotos()]);
            }}
          >
            <RefreshCw size={17} />
          </button>
        )
      }
    >
      {/* Above the people: under them the answer to a press was off the screen. */}
      {!opened && !invite && error && (
        <div role="alert" className="team-answer">
          <Note tone="error">{error}</Note>
        </div>
      )}
      {!opened && !invite && message && (
        <div role="status" className="team-answer">
          <Note>{message}</Note>
        </div>
      )}
      {business.storage === "local" ? (
        <Note tone="warning">
          Тази фабрика е записана локално. Екип и отделни потребителски сесии
          изискват облачно пространство.
        </Note>
      ) : (
        <>
          {requests.length > 0 && (
            <section className="team-requests" aria-label="Искат достъп">
              <h3>Искат достъп</h3>
              {requests.map((r) => (
                <div className="team-request" key={r.user_id}>
                  <AccessRing className="waiting">
                    <MemberPhoto name={r.display_name || r.email} />
                  </AccessRing>
                  <span>
                    <strong>{r.display_name || r.email}</strong>
                    {r.display_name && <small>{r.email}</small>}
                  </span>
                  <div className="action-row">
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() => void change("approve", r.user_id)}
                    >
                      Одобри
                    </button>
                    <button
                      className="button subtle"
                      disabled={busy}
                      onClick={() => void change("decline", r.user_id)}
                    >
                      Откажи
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
          <ul className="team-circles" aria-busy={!loaded}>
            {!loaded &&
              [0, 1, 2].map((i) => (
                <li key={i} aria-hidden="true">
                  <span className="team-circle team-waiting">
                    <AccessRing large />
                    <i />
                  </span>
                </li>
              ))}
            {people.map((m) => (
              <li key={m.user_id}>
                <button
                  type="button"
                  className="team-circle"
                  aria-haspopup="dialog"
                  onClick={(e) => openMember(m.user_id, e.currentTarget)}
                >
                  <AccessRing role={m.role} large>
                    <MemberPhoto name={nameOf(m)} photo={photos[m.user_id]} />
                  </AccessRing>
                  <strong>{nameOf(m)}</strong>
                  <small>{roleLabels[m.role]}</small>
                  {m.user_id === userId ? (
                    <small className="team-you">Вие</small>
                  ) : (
                    m.user_id === owner && <small className="team-you">Собственик</small>
                  )}
                </button>
              </li>
            ))}
            {pending.map((p) => (
              <li key={p.email}>
                <button
                  type="button"
                  className="team-circle"
                  aria-haspopup="dialog"
                  onClick={() => openInvite(p)}
                >
                  <AccessRing className="waiting" large>
                    <Mail size={26} />
                  </AccessRing>
                  <strong>{p.email}</strong>
                  <small>{roleLabels[p.role]}</small>
                  <small className="team-you">Чака въвеждане на кода</small>
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                className="team-circle add"
                aria-haspopup="dialog"
                onClick={() => openInvite("new")}
              >
                <AccessRing className="waiting" large>
                  <Plus size={30} />
                </AccessRing>
                <strong>Добави член</strong>
              </button>
            </li>
          </ul>
          {people.length > 0 && (
            <ul className="team-legend" aria-label="Какво показва пръстенът">
              {(["operator", "editor", "administrator"] as Role[]).map((r) => (
                <li key={r}>
                  <AccessRing role={r} /> {roleLabels[r]}
                </li>
              ))}
            </ul>
          )}
          <div className="team-code">
            <span>
              Код на фабриката
              <small>С него човек с акаунт сам иска достъп до вашата фабрика.</small>
            </span>
            <code>{business.id}</code>
            <CopyButton text={business.id}>Копирай кода</CopyButton>
          </div>
        </>
      )}
      {opened && (
        <MemberDialog
          name={nameOf(opened)}
          photo={photos[opened.user_id]}
          role={opened.role}
          self={opened.user_id === userId}
          owner={opened.user_id === owner}
          busy={busy}
          error={error}
          onRole={(next) => change("role", opened.user_id, next)}
          onRemove={() => remove(opened.user_id)}
          onClose={() => {
            setError("");
            setOpenId("");
            if (removed.current) void load();
            removed.current = false;
          }}
        />
      )}
      {invite && (
        <InviteDialog
          invited={invite === "new" ? undefined : invite}
          message={invite === "new" ? "" : invitation(business, invite.email)}
          busy={busy}
          error={error}
          onAdd={add}
          onCancel={cancelInvite}
          onClose={() => {
            setError("");
            setInvite(undefined);
          }}
        />
      )}
    </Panel>
  );
}
