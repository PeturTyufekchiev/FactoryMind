import { useEffect, useRef, useState } from "react";
import { Bell, Check } from "lucide-react";
import { supabase } from "../../lib/auth";
import { Panel, Note } from "../ui";
import {
  priorities,
  stockState,
  type MaintenanceNotice,
} from "../../domain/maintenance";
import type { MaintenanceData } from "../../lib/maintenance";
import type { Mutate } from "./AssetPassport";
import { Select, localDate } from "./shared";
import { expandInto, leaveDialog, swipeHandlers } from "../../lib/motion";
type BellNotice = MaintenanceNotice & {
  notification_reads: { notification_id: string }[];
};
/** The bell grows into a small window with the newest notices; nobody has to leave the page. */
export function MaintenanceBell({
  workspace,
  onAll,
}: {
  workspace?: string;
  onAll: () => void;
}) {
  const [count, setCount] = useState(0),
    [open, setOpen] = useState(false),
    [notices, setNotices] = useState<BellNotice[]>(),
    [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    setCount(0);
    setNotices(undefined);
    setOpen(false);
    async function load() {
      if (!workspace || !supabase) return;
      const { data, error } = await supabase.rpc("unread_maintenance_notices", {
        p_workspace: workspace,
      });
      if (active && !error) setCount(data);
    }
    void load();
    const interval = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    window.addEventListener("factorymind-notifications", load);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("factorymind-notifications", load);
    };
  }, [workspace]);
  // Read on opening, and again when the number changes while the window is open.
  useEffect(() => {
    if (!open || !workspace || !supabase) return;
    let active = true;
    // shortcut: the 20 newest, page the list here if people need older ones without the section
    void supabase
      .from("maintenance_notifications")
      .select("*,notification_reads(notification_id)")
      .eq("workspace_id", workspace)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (!active) return;
        setError(error ? "Известията не се заредиха. Опитайте отново." : "");
        if (!error) setNotices(data);
      });
    return () => {
      active = false;
    };
  }, [open, workspace, count]);
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    leaveDialog(panel.current, () => setOpen(false), "scale(0.2)");
  }
  async function markRead(id: string) {
    const { error } = await supabase!.rpc("mark_maintenance_notification", {
      p_id: id,
    });
    if (error) return setError("Не се запази. Опитайте отново.");
    setError("");
    setNotices((list) =>
      list?.map((n) =>
        n.id === id ? { ...n, notification_reads: [{ notification_id: id }] } : n,
      ),
    );
    // Its button is gone; the keyboard stays in the window.
    panel.current?.focus();
    window.dispatchEvent(new Event("factorymind-notifications"));
    window.dispatchEvent(new Event("factorymind-notice-read"));
  }
  return (
    <div
      className="bell-menu"
      ref={root}
      onBlur={(e) => {
        if (
          e.relatedTarget &&
          !e.currentTarget.contains(e.relatedTarget as Node)
        )
          close();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.preventDefault();
        close();
        trigger.current?.focus();
      }}
    >
      <button
        ref={trigger}
        className="icon-button maintenance-bell"
        aria-label={`Сервизни известия${count ? `, ${count} непрочетени` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() =>
          open ? close() : expandInto("bell-notices", () => setOpen(true))
        }
      >
        <Bell size={18} />
        {count > 0 && <b>{count > 99 ? "99+" : count}</b>}
      </button>
      {open && (
        <div
          className="profile-dropdown bell-notices"
          role="dialog"
          aria-label="Сервизни известия"
          tabIndex={-1}
          ref={panel}
        >
          <h2>Известия</h2>
          {error && <Note tone="error">{error}</Note>}
          {workspace && !notices && !error && (
            <p className="muted" role="status">
              Зареждане…
            </p>
          )}
          {(!workspace || notices?.length === 0) && (
            <p className="muted">Няма известия.</p>
          )}
          {!!notices?.length && (
            <ul>
              {notices.map((n) => {
                const read = n.notification_reads.length > 0;
                return (
                  <li key={n.id} className={read ? "read" : undefined}>
                    <div>
                      <strong>{n.title}</strong>
                      <small>
                        <span className={`badge priority-${n.priority}`}>
                          {priorities[n.priority] ?? n.priority}
                        </span>{" "}
                        {localDate(n.created_at)}
                      </small>
                    </div>
                    {!read && (
                      <button
                        className="icon-button"
                        aria-label={`Маркирай като прочетено: ${n.title}`}
                        title="Маркирай като прочетено"
                        onClick={() => void markRead(n.id)}
                      >
                        <Check size={16} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <button
            className="bell-all"
            onClick={() => {
              setOpen(false);
              onAll();
            }}
          >
            Всички известия
          </button>
        </div>
      )}
    </div>
  );
}
export function Notifications({
  data,
  editable,
  workspace,
  mutate,
  onAsset,
  onJob,
  onParts,
  onPreventive,
}: {
  data: MaintenanceData;
  editable: boolean;
  workspace: string;
  mutate: Mutate;
  onAsset: (id: string) => void;
  onJob: (id: string) => void;
  onParts: () => void;
  onPreventive: (asset: string) => void;
}) {
  const [category, setCategory] = useState(""),
    [onlyUnread, setOnlyUnread] = useState(false),
    [error, setError] = useState(""),
    [expanded, setExpanded] = useState(false);
  const notices = data.notices
    .filter(
      (n) =>
        (!category || n.category === category) &&
        (!onlyUnread || !data.reads.some((r) => r.notification_id === n.id)),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Many notices start as a stack: the newest on top, the rest drop in on request.
  const stacked = !expanded && notices.length > 2;
  return (
    <Panel title="Център за сервизни известия">
      <Note tone={data.scheduler ? "info" : "warning"}>
        {data.scheduler
          ? "Сървърният график е активен: проверка на всеки 30 минути, независимо дали сайтът е отворен."
          : "Няма потвърден сървърен график. Бутонът по-долу извършва проверка сега; това не е постоянно сървърно наблюдение."}
      </Note>
      <div className="am-toolbar">
        <Select
          label="Категория известия"
          value={category}
          onChange={setCategory}
          options={Object.entries({
            service: "Профилактика",
            hours: "Работни часове",
            warranty: "Гаранция",
            stock: "Резервни части",
            task: "Задачи",
            overdue: "Просрочени",
          }).map(([id, name]) => ({ id, name }))}
          empty="Всички категории"
        />
        <label className="am-consent">
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
          />{" "}
          Само непрочетени
        </label>
        <button
          className="button subtle"
          onClick={async () => {
            try {
              await mutate("refresh_maintenance_alerts", {
                p_workspace: workspace,
              });
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Провери сроковете сега
        </button>
      </div>
      {error && <Note tone="error">{error}</Note>}
      <div className={`am-stack ${expanded ? "expanded" : ""}`}>
        {(stacked ? notices.slice(0, 1) : notices).map((n) => {
          const read = data.reads.some((r) => r.notification_id === n.id),
            part = data.parts.find((p) => p.id === n.part_id),
            stock = part ? stockState(part, data.reservations) : null;
          const markRead = async () => {
            try {
              await mutate("mark_maintenance_notification", { p_id: n.id });
            } catch (e) {
              setError((e as Error).message);
            }
          };
          return (
            <article
              className={`am-notice ${read ? "read" : "swipeable"}`}
              key={n.id}
              {...(read ? {} : swipeHandlers(() => void markRead()))}
            >
              {!read && (
                <div className="swipe-under" aria-hidden="true">
                  ✓ Прочетено
                </div>
              )}
              <div className="swipe-body">
                <span className={`badge priority-${n.priority}`}>
                  {priorities[n.priority] ?? n.priority}
                </span>
                <h3>{n.title}</h3>
                <small>
                  {localDate(n.created_at)} · {n.category}
                </small>
                {part && stock && (
                  <p className="micro">
                    {part.catalogue} · свободни {stock.available} ·
                    препоръчана заявка {stock.order} ·{" "}
                    {part.supplier || "Няма доставчик"} · съвместими:{" "}
                    {part.compatible_assets
                      .map(
                        (id) => data.assets.find((a) => a.id === id)?.name,
                      )
                      .filter(Boolean)
                      .join(", ") || "не са посочени"}
                  </p>
                )}
                <div className="button-group">
                  {n.asset_id && (
                    <button
                      className="button subtle"
                      onClick={() => onAsset(n.asset_id!)}
                    >
                      Отвори паспорта
                    </button>
                  )}
                  {n.job_id && (
                    <button
                      className="button subtle"
                      onClick={() => onJob(n.job_id!)}
                    >
                      Отвори задачите
                    </button>
                  )}
                  {n.part_id && (
                    <button className="button subtle" onClick={onParts}>
                      Отвори склада
                    </button>
                  )}
                  {editable &&
                    n.asset_id &&
                    ["service", "hours"].includes(n.category) && (
                      <button
                        className="button primary"
                        onClick={() => onPreventive(n.asset_id!)}
                      >
                        Създай профилактика
                      </button>
                    )}
                  {!read && (
                    <button
                      className="button subtle"
                      onClick={() => void markRead()}
                    >
                      Маркирай като прочетено
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
        {stacked && (
          <button
            type="button"
            className="am-stack-more"
            aria-expanded="false"
            onClick={() => setExpanded(true)}
          >
            <span className="am-stack-edge" aria-hidden="true" />
            <span className="am-stack-edge" aria-hidden="true" />
            {`Покажи още ${notices.length - 1} известия`}
          </button>
        )}
      </div>
      {!notices.length && (
        <p className="muted">Няма известия за избраните условия.</p>
      )}
    </Panel>
  );
}
