import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Building2,
  Check,
  CircleSlash,
  Clock3,
  History,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldEllipsis,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Brand } from "./AuthForms";
import { Note } from "./ui";
import { TwoFactorSettings } from "./SecurityForms";
import { Unfold } from "./Unfold";
import { uiLocale } from "../i18n/translate";
import {
  deleteCompany,
  fetchPlatformActivity,
  fetchPlatformCompanies,
  restoreCompany,
  reviewCompany,
  suspendCompany,
  type PlatformActivity,
  type PlatformActivityAction,
  type PlatformCompany,
} from "../lib/platform";

type Tab = "pending" | "approved" | "rejected" | "history";
type Action = "reject" | "suspend" | "delete" | null;

function when(iso: string | null) {
  return iso
    ? new Date(iso).toLocaleString(uiLocale(), {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
}

const statusLabel: Record<PlatformCompany["status"], string> = {
  pending: "Чака одобрение",
  approved: "Активна",
  rejected: "Спряна или отказана",
};

function CompanyCard({
  company,
  onChanged,
}: {
  company: PlatformCompany;
  onChanged: () => Promise<void>;
}) {
  const [action, setAction] = useState<Action>(null);
  const [note, setNote] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
      setAction(null);
      await onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const initials = company.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <article className={`company-card ${company.status}`}>
      <header>
        <span className="company-card-icon" aria-hidden="true">
          {initials || <Building2 size={18} />}
        </span>
        <div>
          <h3>{company.name}</h3>
          <small>
            {[company.sector, company.product].filter(Boolean).join(" · ") ||
              "Без описан сектор"}
          </small>
        </div>
        <span className={`company-status ${company.status}`}>
          {statusLabel[company.status]}
        </span>
      </header>
      {company.description && <p>{company.description}</p>}
      <dl>
        <div>
          <dt>Създадена от</dt>
          <dd>
            {company.ownerName || "—"}
            {company.ownerEmail && <small>{company.ownerEmail}</small>}
          </dd>
        </div>
        <div>
          <dt>Подадена</dt>
          <dd>{when(company.submittedAt)}</dd>
        </div>
        <div>
          <dt>Членове</dt>
          <dd>{company.members}</dd>
        </div>
        {company.reviewedAt && (
          <div>
            <dt>Последна промяна</dt>
            <dd>{when(company.reviewedAt)}</dd>
          </div>
        )}
        {company.note && (
          <div className="wide">
            <dt>Причина</dt>
            <dd>{company.note}</dd>
          </div>
        )}
      </dl>

      {(action === "reject" || action === "suspend") && (
        <div className="company-confirm">
          <label className="field">
            <span>
              {action === "reject"
                ? "Причина за отказа (вижда я заявителят)"
                : "Причина за спирането (вижда я собственикът на фирмата)"}
            </span>
            <textarea
              rows={2}
              required
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="company-actions">
            <button
              className="button danger"
              disabled={busy || !note.trim()}
              onClick={() =>
                void run(() =>
                  action === "reject"
                    ? reviewCompany(company.workspaceId, false, note)
                    : suspendCompany(company.workspaceId, note),
                )
              }
            >
              <X size={15} />{" "}
              {action === "reject" ? "Потвърди отказа" : "Спри достъпа"}
            </button>
            <button
              className="button subtle"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              Назад
            </button>
          </div>
        </div>
      )}

      {action === "delete" && (
        <div className="company-confirm danger-zone">
          <p>
            <strong>Изтриването е окончателно.</strong> Изчезват фирмата,
            членовете ѝ, машините, сервизните записи и споделените сценарии.
            Не може да се върне.
          </p>
          <label className="field">
            <span>
              Напишете <b>{company.name}</b>, за да потвърдите
            </span>
            <input
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="company-actions">
            <button
              className="button danger"
              disabled={busy || confirmation !== company.name}
              onClick={() =>
                void run(() =>
                  deleteCompany(company.workspaceId, confirmation),
                )
              }
            >
              <Trash2 size={15} /> Изтрий завинаги
            </button>
            <button
              className="button subtle"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              Назад
            </button>
          </div>
        </div>
      )}

      {action === null && (
        <div className="company-actions">
          {company.status === "pending" && (
            <>
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    reviewCompany(company.workspaceId, true, ""),
                  )
                }
              >
                <Check size={15} /> Одобри
              </button>
              <button
                className="button subtle"
                disabled={busy}
                onClick={() => setAction("reject")}
              >
                Откажи
              </button>
            </>
          )}
          {company.status === "approved" && (
            <button
              className="button subtle"
              disabled={busy}
              onClick={() => setAction("suspend")}
            >
              <CircleSlash size={15} /> Спри достъпа
            </button>
          )}
          {company.status === "rejected" && (
            <button
              className="button subtle"
              disabled={busy}
              onClick={() =>
                void run(() => restoreCompany(company.workspaceId))
              }
            >
              <RotateCcw size={15} /> Възстанови
            </button>
          )}
          {company.status !== "pending" && (
            <button
              className="button ghost-danger"
              disabled={busy}
              onClick={() => {
                setConfirmation("");
                setAction("delete");
              }}
            >
              <Trash2 size={15} /> Изтрий
            </button>
          )}
        </div>
      )}
      {error && <Note tone="error">{error}</Note>}
    </article>
  );
}

const activityText: Record<PlatformActivityAction, { label: string; tone: string }> = {
  business_created: { label: "Подаде заявка", tone: "amber" },
  business_resubmitted: { label: "Подаде заявката отново", tone: "amber" },
  business_approved: { label: "Одобрена", tone: "green" },
  business_rejected: { label: "Отказана или спряна", tone: "red" },
  business_suspended: { label: "Достъпът е спрян", tone: "red" },
  business_restored: { label: "Възстановена", tone: "green" },
  business_deleted_by_platform: { label: "Изтрита", tone: "red" },
};

function ActivityList({ items }: { items: PlatformActivity[] }) {
  return (
    <ol className="console-timeline">
      {items.map((item, index) => {
        const text = activityText[item.action];
        return (
          <li key={`${item.at}-${index}`} className={text.tone}>
            <span className="console-timeline-dot" aria-hidden="true" />
            <div>
              <strong>{item.company || "Без име"}</strong>
              <span>{text.label}</span>
            </div>
            <small>
              {when(item.at)}
              {item.actor && <> · {item.actor}</>}
            </small>
          </li>
        );
      })}
    </ol>
  );
}

function Stat({
  tone,
  icon,
  label,
  value,
}: {
  tone: string;
  icon: ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className={`console-stat ${tone}`}>
      <span className="console-stat-icon" aria-hidden="true">
        {icon}
      </span>
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </div>
  );
}

/**
 * Console for the platform owner account: approve new companies, suspend or
 * remove existing ones, without any of their production data.
 */
export function PlatformConsole({
  user,
  logout,
}: {
  user: User;
  logout: () => Promise<void>;
}) {
  const [companies, setCompanies] = useState<PlatformCompany[]>([]);
  const [activity, setActivity] = useState<PlatformActivity[] | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [error, setError] = useState("");
  const [security, setSecurity] = useState(false);

  async function load() {
    setBusy(true);
    setError("");
    try {
      setCompanies(await fetchPlatformCompanies());
      setLoadedAt(new Date());
      // The timeline is optional: before its database change exists it stays hidden.
      setActivity(await fetchPlatformActivity().catch(() => null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, [user.id]);

  const counts = useMemo(
    () => ({
      pending: companies.filter((c) => c.status === "pending").length,
      approved: companies.filter((c) => c.status === "approved").length,
      rejected: companies.filter((c) => c.status === "rejected").length,
      members: companies
        .filter((c) => c.status === "approved")
        .reduce((sum, c) => sum + c.members, 0),
    }),
    [companies],
  );
  const needle = query.trim().toLocaleLowerCase();
  const shown = companies.filter(
    (c) =>
      c.status === tab &&
      (!needle ||
        [c.name, c.ownerEmail, c.ownerName, c.sector, c.product]
          .filter((v): v is string => !!v)
          .some((v) => v.toLocaleLowerCase().includes(needle))),
  );
  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "pending", label: "Чакащи", count: counts.pending },
    { id: "approved", label: "Активни", count: counts.approved },
    { id: "rejected", label: "Спрени и отказани", count: counts.rejected },
  ];
  const showHistory = tab === "history";

  return (
    <main className="platform-console">
      <header className="console-topbar">
        <Brand />
        <div className="console-account">
          <span className="console-avatar" aria-hidden="true">
            {(user.email ?? "?")[0].toUpperCase()}
          </span>
          <span className="console-account-text">
            <strong>Собственик на платформата</strong>
            <small>{user.email}</small>
          </span>
          <span className="console-divider" aria-hidden="true" />
          <button
            className={`icon-button console-security ${security ? "active" : ""}`}
            aria-label="Сигурност на профила"
            title="Сигурност на профила"
            aria-expanded={security}
            onClick={() => setSecurity((open) => !open)}
          >
            <ShieldEllipsis size={16} />
          </button>
          <button
            className="button subtle console-logout"
            onClick={() => void logout().catch((e) => setError(e.message))}
          >
            <LogOut size={15} /> Изход
          </button>
        </div>
      </header>

      <Unfold open={security}>
        <section className="console-panel console-security-panel">
          <h2>Сигурност на профила</h2>
          <TwoFactorSettings compact />
        </section>
      </Unfold>

      <section className="console-hero">
        <span className="console-hero-badge">
          <ShieldCheck size={14} /> Конзола на платформата
        </span>
        <h1>
          {counts.pending
            ? `${counts.pending} ${counts.pending === 1 ? "фирма чака" : "фирми чакат"} вашето решение`
            : loadedAt
              ? "Всички заявки са прегледани"
              : error
                ? "Списъкът с фирми не се зареди"
                : "Зареждане…"}
        </h1>
        <p>
          Одобрявайте нови фирми, спирайте достъпа или премахвайте фирми.
          Производствените им данни остават скрити за вас.
        </p>
      </section>

      <section className="console-stats">
        <Stat
          tone="amber"
          icon={<Clock3 size={18} />}
          label="Чакат одобрение"
          value={counts.pending}
        />
        <Stat
          tone="green"
          icon={<Building2 size={18} />}
          label="Активни фирми"
          value={counts.approved}
        />
        <Stat
          tone="cyan"
          icon={<Users size={18} />}
          label="Потребители в активни фирми"
          value={counts.members}
        />
        <Stat
          tone="red"
          icon={<CircleSlash size={18} />}
          label="Спрени или отказани"
          value={counts.rejected}
        />
      </section>

      <section className="console-panel">
        <div className="console-toolbar">
          <div className="console-tabs" role="tablist" aria-label="Фирми">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={tab === t.id ? "active" : ""}
                onClick={() => setTab(t.id)}
              >
                {t.label}
                <span>{t.count}</span>
              </button>
            ))}
            {activity && (
              <button
                role="tab"
                aria-selected={showHistory}
                className={showHistory ? "active" : ""}
                onClick={() => setTab("history")}
              >
                <History size={13} aria-hidden="true" /> История
              </button>
            )}
          </div>
          <label className="console-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Фирма или имейл"
              aria-label="Търси фирма или имейл"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            className="icon-button console-refresh"
            disabled={busy}
            aria-label="Обнови списъка"
            title={
              loadedAt
                ? `Обновено в ${loadedAt.toLocaleTimeString(uiLocale(), { timeStyle: "short" })}`
                : "Обнови списъка"
            }
            onClick={() => void load()}
          >
            <RefreshCw size={16} className={busy ? "spin" : undefined} />
          </button>
        </div>
        {error && <Note tone="error">{error}</Note>}
        {showHistory && activity && (
          activity.length ? (
            <ActivityList
              items={activity.filter(
                (item) =>
                  !needle ||
                  (item.company ?? "").toLocaleLowerCase().includes(needle),
              )}
            />
          ) : (
            <div className="console-empty">
              <History size={22} />
              <p>Още няма решения за фирми.</p>
            </div>
          )
        )}
        {!showHistory && !busy && loadedAt && !shown.length && (
          <div className="console-empty">
            <Check size={22} />
            <p>
              {needle
                ? "Няма фирми, които отговарят на търсенето."
                : tab === "pending"
                  ? "Няма фирми, които чакат одобрение."
                  : tab === "approved"
                    ? "Още няма активни фирми."
                    : "Няма спрени или отказани фирми."}
            </p>
          </div>
        )}
        <div className="company-list">
          {shown.map((company) => (
            <CompanyCard
              key={company.workspaceId}
              company={company}
              onChanged={load}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
