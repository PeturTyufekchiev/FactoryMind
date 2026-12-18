import {
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { Users, UserPlus, LoaderCircle } from "lucide-react";
import { supabase, roleLabels, type Role } from "../lib/auth";
import type { Business } from "../lib/businesses";
import { MemberDialog } from "./MemberDialog";
import { MemberPhoto } from "./ProfilePhoto";
import { Panel, Note, Field } from "./ui";
export function BusinessTeam({ business }: { business: Business }) {
  const [requests, setRequests] = useState<
    { user_id: string; display_name: string; email: string }[]
  >([]);
  async function loadRequests() {
    if (!supabase || business.storage !== "cloud") return;
    const result = await supabase.rpc("list_business_join_requests", {
      p_workspace: business.id,
    });
    if (result.error) {
      setRequests([]);
      return;
    }
    setRequests(result.data ?? []);
  }
  async function change(
    action: "role" | "approve" | "decline",
    id: string,
    next?: Role,
  ) {
    if (!supabase || busy) return;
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
    } catch (e) {
      setError((e as { message: string }).message);
    } finally {
      setBusy(false);
    }
  }
  const [members, setMembers] = useState<
      { user_id: string; display_name: string; role: Role }[]
    >([]),
    [photos, setPhotos] = useState<Record<string, string>>({}),
    [openId, setOpenId] = useState(""),
    [showAll, setShowAll] = useState(false),
    [pending, setPending] = useState<{ email: string; role: Role }[]>([]),
    [email, setEmail] = useState(""),
    [role, setRole] = useState<Role>("operator"),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    if (!supabase || business.storage !== "cloud") return;
    const [m, p] = await Promise.all([
      supabase.rpc("list_business_members", { p_workspace: business.id }),
      supabase
        .from("business_invites")
        .select("email,role")
        .eq("workspace_id", business.id),
    ]);
    if (m.error || p.error) setError("Екипът не се зареди.");
    else {
      setMembers(m.data ?? []);
      setPending(p.data ?? []);
    }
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
  function openMember(id: string) {
    setError("");
    setMessage("");
    setOpenId(id);
  }
  const opened = members.find((m) => m.user_id === openId);
  useEffect(() => {
    setOpenId("");
    void load();
    void loadRequests();
    void loadPhotos();
  }, [business.id]);
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.rpc("add_business_member", {
        p_workspace: business.id,
        p_email: email,
        p_role: role,
      });
      if (error) throw Error(error.message);
      setMessage(
        data === "pending_registration"
          ? "Поканата е записана. Изпратете на човека кода на фабриката: с него и със същия имейл получава достъп. Не е изпратен имейл от тази операция."
          : "Потребителят е добавен към фабриката.",
      );
      setEmail("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Екип на фабриката" action={<Users size={18} />}>
      <p className="muted">
        Достъпът важи само за „{business.profile.name}“. Паролите се задават
        лично при регистрация.
      </p>
      {business.storage === "local" ? (
        <Note tone="warning">
          Тази фабрика е записана локално. Екип и отделни потребителски сесии
          изискват облачно пространство.
        </Note>
      ) : (
        <>
          <Field label="Код на фабриката за заявка">
            <input
              readOnly
              value={business.id}
              onFocus={(e) => e.currentTarget.select()}
            />
          </Field>
          <button
            type="button"
            className="button subtle"
            onClick={() => 
              void Promise.all([load(), loadRequests(), loadPhotos()])
            }
          >
            Обнови екипа и заявките
          </button>
          {requests.length > 0 && (
            <section>
              <h3>Заявки за присъединяване</h3>
              {requests.map((r) => (
                <div className="stat-row" key={r.user_id}>
                  <span>
                    {r.display_name || r.email}{" "}
                    <small>{r.display_name ? r.email : ""}</small>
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
          {members.length > 0 && (
            <div
              className="avatar-fan"
              role="group"
              aria-label={`Екип: ${members.map((m) => m.display_name || "Член на екипа").join(", ")}`}
            >
              {members.slice(0, showAll ? undefined : 5).map((m, i) => {
                const name = m.display_name || "Член на екипа";
                return (
                  <button
                    type="button"
                    key={m.user_id}
                    className="avatar-chip"
                    style={{ "--i": i } as CSSProperties}
                    data-name={name}
                    aria-label={name}
                    aria-haspopup="dialog"
                    onClick={() => openMember(m.user_id)}
                  >
                    <MemberPhoto name={name} photo={photos[m.user_id]} />
                  </button>
                );
              })}
              {!showAll && members.length > 5 && (
                <button
                  type="button"
                  className="avatar-chip more"
                  style={{ "--i": 5 } as CSSProperties}
                  aria-label="Покажи останалите"
                  onClick={() => setShowAll(true)}
                >
                  +{members.length - 5}
                </button>
              )}
            </div>
          )}
          <div className="team-list">
            {members.map((m) => (
              <div className="stat-row" key={m.user_id}>
                <strong>{m.display_name || "Член на екипа"}</strong>
                <select
                  aria-label={`Роля на ${m.display_name || "член на екипа"}`}
                  value={m.role}
                  disabled={busy}
                  onChange={(e) =>
                    void change("role", m.user_id, e.target.value as Role)
                  }
                >
                  {(Object.keys(roleLabels) as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {roleLabels[r]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {pending.map((p) => (
              <div className="stat-row" key={p.email}>
                <span>
                  {p.email}
                  <small className="block muted">Чака въвеждане на кода</small>
                </span>
                <span className="badge amber">{roleLabels[p.role]}</span>
              </div>
            ))}
          </div>
          <form onSubmit={add} className="team-form">
            <Field label="Имейл на член">
              <input
                aria-label="Имейл на член"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Роля във фабриката">
              <select
                aria-label="Роля във фабриката"
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                <option value="operator">Оператор</option>
                <option value="editor">Редактор</option>
                <option value="administrator">Администратор</option>
              </select>
            </Field>
            <button className="button primary" disabled={busy}>
              {busy ? (
                <LoaderCircle className="spin" size={15} />
              ) : (
                <UserPlus size={15} />
              )}{" "}
              Добави член
            </button>
          </form>
          <div className="team-help micro muted">
            <p>За нов адрес използвайте „Създай акаунт“ на екрана за вход.</p>
            <p>
              Поканеният влиза с този имейл, избира „Изпращам заявка до
              съществуваща фабрика“ и въвежда кода на фабриката. Дайте му кода
              лично.
            </p>
            <p>Всеки потребител задава своята парола лично.</p>
          </div>
        </>
      )}
      {opened && (
        <MemberDialog
          name={opened.display_name || "Член на екипа"}
          photo={photos[opened.user_id]}
          role={opened.role}
          busy={busy}
          error={error}
          message={message}
          onRole={(next) => void change("role", opened.user_id, next)}
          onClose={() => setOpenId("")}
        />
      )}
      {!opened && error && <Note tone="error">{error}</Note>}
      {!opened && message && (
        <div role="status">
          <Note>{message}</Note>
        </div>
      )}
    </Panel>
  );
}
