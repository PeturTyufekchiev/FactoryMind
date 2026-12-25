import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Check, Minus, Plus } from "lucide-react";
import { isRole, roleAbilities, roleChange } from "../domain/roles";
import { roleLabels, supabase, type Role } from "../lib/auth";

interface Notice {
  id: string;
  workspaceName: string;
  from: Role;
  to: Role;
  changedBy: string;
}

/** Shows, once, that an administrator changed the member's role. */
export function RoleChangeNotice({ userId }: { userId: string | null }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  useEffect(() => {
    setNotices([]);
    if (!userId || !supabase) return;
    let alive = true;
    void supabase.rpc("my_role_notices").then(({ data, error }) => {
      if (!alive || error || !Array.isArray(data)) return;
      setNotices(
        (data as Array<Record<string, unknown>>).flatMap((row) =>
          isRole(row.old_role) && isRole(row.new_role)
            ? [
                {
                  id: String(row.id),
                  workspaceName: String(row.workspace_name ?? ""),
                  from: row.old_role,
                  to: row.new_role,
                  changedBy: String(row.changed_by_name ?? ""),
                },
              ]
            : [],
        ),
      );
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  const close = useCallback((id: string) => {
    setNotices((all) => all.filter((n) => n.id !== id));
    // Sent only by "then": without it the notice came back at every sign-in.
    void supabase?.rpc("acknowledge_role_notice", { p_notice: id }).then();
  }, []);

  const notice = notices[0];
  return notice ? <RoleDialog key={notice.id} notice={notice} onClose={close} /> : null;
}

function RoleDialog({ notice, onClose }: { notice: Notice; onClose: (id: string) => void }) {
  const root = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = root.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  const change = roleChange(notice.from, notice.to);
  const items = change.promoted ? change.gained : change.lost;
  return (
    <dialog
      ref={root}
      className={`role-notice ${change.promoted ? "up" : "down"}`}
      aria-labelledby="role-notice-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose(notice.id);
      }}
    >
      <span className="role-notice-icon" aria-hidden="true">
        {change.promoted ? <ArrowUpRight size={22} /> : <ArrowDownRight size={22} />}
      </span>
      <h2 id="role-notice-title">
        {change.promoted ? "Имате нова роля" : "Ролята ви е променена"}
      </h2>
      <p>
        {notice.workspaceName ? <b>{notice.workspaceName}</b> : "Във фирмата"}
        {notice.workspaceName ? ": " : " "}
        {notice.changedBy ? `${notice.changedBy} промени` : "администраторът промени"} ролята
        ви от <b>{roleLabels[notice.from]}</b> на <b>{roleLabels[notice.to]}</b>.
      </p>
      <h3>{change.promoted ? "Вече можете още:" : "Вече нямате достъп до:"}</h3>
      <ul className="role-notice-list">
        {items.map((text) => (
          <li key={text}>
            {change.promoted ? <Plus size={14} /> : <Minus size={14} />} {text}
          </li>
        ))}
      </ul>
      {!change.promoted && (
        <>
          <h3>Като {roleLabels[notice.to].toLowerCase()} продължавате да можете:</h3>
          <ul className="role-notice-list kept">
            {roleAbilities(notice.to).map((text) => (
              <li key={text}>
                <Check size={14} /> {text}
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="button primary" onClick={() => onClose(notice.id)}>
        Разбрах
      </button>
    </dialog>
  );
}
