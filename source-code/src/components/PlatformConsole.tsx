import { useEffect, useState } from "react";
import { Building2, Check, Clock3, RefreshCw, X } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Brand } from "./AuthForms";
import { Note, Panel } from "./ui";
import { uiLocale } from "../i18n/translate";
import {
  fetchPlatformCompanies,
  reviewCompany,
  type PlatformCompany,
} from "../lib/platform";

function when(iso: string | null) {
  return iso ? new Date(iso).toLocaleString(uiLocale()) : "—";
}

function CompanyCard({
  company,
  onReviewed,
}: {
  company: PlatformCompany;
  onReviewed: () => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function review(approve: boolean) {
    setBusy(true);
    setError("");
    try {
      await reviewCompany(company.workspaceId, approve, note);
      await onReviewed();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`company-card ${company.status}`}>
      <header>
        <span className="company-card-icon" aria-hidden="true">
          <Building2 size={18} />
        </span>
        <div>
          <h3>{company.name}</h3>
          <small>
            {[company.sector, company.product].filter(Boolean).join(" · ")}
          </small>
        </div>
        <span className={`company-status ${company.status}`}>
          {company.status === "pending"
            ? "Чака одобрение"
            : company.status === "approved"
              ? "Одобрена"
              : "Отказана"}
        </span>
      </header>
      {company.description && <p>{company.description}</p>}
      <dl>
        <div>
          <dt>Създадена от</dt>
          <dd>
            {company.ownerName || "—"}
            {company.ownerEmail && <> · {company.ownerEmail}</>}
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
            <dt>Прегледана</dt>
            <dd>{when(company.reviewedAt)}</dd>
          </div>
        )}
        {company.note && (
          <div>
            <dt>Причина за отказ</dt>
            <dd>{company.note}</dd>
          </div>
        )}
      </dl>
      {company.status === "pending" && (
        <>
          {rejecting && (
            <label className="field">
              <span>Причина за отказа (вижда я заявителят)</span>
              <textarea
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          )}
          <div className="action-row">
            {rejecting ? (
              <>
                <button
                  className="button danger"
                  disabled={busy}
                  onClick={() => void review(false)}
                >
                  <X size={15} /> Потвърди отказа
                </button>
                <button
                  className="button subtle"
                  disabled={busy}
                  onClick={() => setRejecting(false)}
                >
                  Назад
                </button>
              </>
            ) : (
              <>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void review(true)}
                >
                  <Check size={15} /> Одобри
                </button>
                <button
                  className="button subtle"
                  disabled={busy}
                  onClick={() => setRejecting(true)}
                >
                  Откажи
                </button>
              </>
            )}
          </div>
        </>
      )}
      {error && <Note tone="error">{error}</Note>}
    </article>
  );
}

/**
 * Console for the platform owner account: approve new companies and see every
 * company at a glance, without any of their production data.
 */
export function PlatformConsole({
  user,
  logout,
}: {
  user: User;
  logout: () => Promise<void>;
}) {
  const [companies, setCompanies] = useState<PlatformCompany[]>([]);
  const [tab, setTab] = useState<"pending" | "history">("pending");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setBusy(true);
    setError("");
    try {
      setCompanies(await fetchPlatformCompanies());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, [user.id]);

  const pending = companies.filter((c) => c.status === "pending");
  const history = companies.filter((c) => c.status !== "pending");
  const shown = tab === "pending" ? pending : history;

  return (
    <main className="platform-console">
      <header className="platform-console-head">
        <Brand />
        <div className="action-row">
          <button
            className="button subtle"
            disabled={busy}
            onClick={() => void load()}
          >
            <RefreshCw size={15} /> Обнови
          </button>
          <button
            className="button subtle"
            onClick={() => void logout().catch((e) => setError(e.message))}
          >
            Изход
          </button>
        </div>
      </header>
      <section className="platform-console-stats">
        <div className="kpi">
          <div className="kpi-label">Чакат одобрение</div>
          <div className="kpi-value">{pending.length}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Одобрени фирми</div>
          <div className="kpi-value">
            {companies.filter((c) => c.status === "approved").length}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Потребители във фирми</div>
          <div className="kpi-value">
            {companies.reduce((sum, c) => sum + c.members, 0)}
          </div>
        </div>
      </section>
      <Panel title="Конзола на платформата">
        <div className="segmented" role="tablist" aria-label="Фирми">
          <button
            role="tab"
            aria-selected={tab === "pending"}
            className={tab === "pending" ? "active" : ""}
            onClick={() => setTab("pending")}
          >
            <Clock3 size={14} /> Чакащи · {pending.length}
          </button>
          <button
            role="tab"
            aria-selected={tab === "history"}
            className={tab === "history" ? "active" : ""}
            onClick={() => setTab("history")}
          >
            История · {history.length}
          </button>
        </div>
        {error && <Note tone="error">{error}</Note>}
        {!busy && !shown.length && (
          <p className="muted">
            {tab === "pending"
              ? "Няма фирми, които чакат одобрение."
              : "Още няма прегледани фирми."}
          </p>
        )}
        <div className="company-list">
          {shown.map((company) => (
            <CompanyCard
              key={company.workspaceId}
              company={company}
              onReviewed={load}
            />
          ))}
        </div>
      </Panel>
    </main>
  );
}
