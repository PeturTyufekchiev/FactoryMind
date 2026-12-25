import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, LogOut, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";
import { supabase } from "../lib/auth";
import { confirmTranslated } from "../i18n/translate";
import {
  LEAKED_PASSWORD_MESSAGE,
  isPasswordLeaked,
} from "../lib/pwned-password";
import { MIN_PASSWORD_LENGTH, validateNewPassword } from "../domain/password";
import { Field, Note, Panel } from "./ui";
import { unlock } from "../lib/achievements";
import { PasswordChecklist, PasswordInput } from "./PasswordFields";

const CODE_PATTERN = /^\d{6}$/;
export const NO_CONNECTION = "Няма връзка със сървъра. Опитайте отново.";

function cleanCode(value: string) {
  return value.replace(/\D/g, "").slice(0, 6);
}

/** Asks for the link that lets a user choose a new password. */
export function PasswordResetRequest({
  initialEmail,
  onBack,
}: {
  initialEmail: string;
  onBack: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || !event.currentTarget.reportValidity()) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: window.location.origin },
      );
      // The same answer whether or not the address has a profile.
      if (error && error.status === 429)
        setError("Твърде много заявки. Изчакайте малко и опитайте отново.");
      else if (isAuthRetryableFetchError(error)) setError(NO_CONNECTION);
      else setSent(true);
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="security-form">
      {sent ? (
        <div role="status">
          <Note>
            Ако има профил с този имейл, изпратихме линк за нова парола.
            Проверете и папката за спам.
          </Note>
        </div>
      ) : (
        <>
          <p className="muted">
            Въведете имейла на профила. Ще получите линк, с който да изберете
            нова парола.
          </p>
          <Field label="Имейл">
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {error && (
            <div role="alert">
              <Note tone="error">{error}</Note>
            </div>
          )}
          <button className="button primary full" disabled={busy}>
            <KeyRound size={15} /> Изпрати линк
          </button>
        </>
      )}
      <button type="button" className="button subtle full" onClick={onBack}>
        Назад към входа
      </button>
    </form>
  );
}

/** Shown after the user opens the reset link: chooses the new password. */
export function PasswordRecovery({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    const issue = validateNewPassword(password, confirmation);
    if (issue) return setError(issue);
    setBusy(true);
    setError("");
    try {
      if (await isPasswordLeaked(password)) {
        setError(LEAKED_PASSWORD_MESSAGE);
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error)
        setError(
          error.code === "same_password"
            ? "Новата парола трябва да е различна от старата."
            : isAuthRetryableFetchError(error)
              ? NO_CONNECTION
              : "Паролата не беше сменена. Отворете линка от писмото отново.",
        );
      else onDone();
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="security-screen">
      <section className="security-card">
        <span className="security-icon" aria-hidden="true">
          <KeyRound size={22} />
        </span>
        <h1>Изберете нова парола</h1>
        <p className="muted">
          Изпълнете изискванията под полето. След смяната влизате директно.
        </p>
        <form noValidate onSubmit={submit} className="security-form">
          <Field label="Нова парола">
            <PasswordInput
              aria-label="Нова парола"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              aria-describedby="recovery-password-hint"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <PasswordChecklist id="recovery-password-hint" password={password} />
          </Field>
          <Field label="Повторете новата парола">
            <input
              type="password"
              autoComplete="new-password"
              required
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </Field>
          {error && (
            <div role="alert">
              <Note tone="error">{error}</Note>
            </div>
          )}
          <button className="button primary full" disabled={busy}>
            Запази новата парола
          </button>
        </form>
      </section>
    </main>
  );
}

export type Assurance = "checking" | "ok" | "needs-code";

/**
 * Whether the signed-in session still has to confirm a code from an
 * authenticator app. Read from the session itself, so it costs no request.
 */
export function useAssurance(user: User | null): Assurance {
  const [state, setState] = useState<{ id: string | null; value: Assurance }>({
    id: null,
    value: "checking",
  });
  useEffect(() => {
    if (!supabase || !user) return;
    let current = true;
    void supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(({ data }) => {
        if (!current) return;
        const needs =
          data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
        setState({ id: user.id, value: needs ? "needs-code" : "ok" });
      })
      // Without an answer the server still enforces its own rules.
      .catch(() => current && setState({ id: user.id, value: "ok" }));
    return () => {
      current = false;
    };
    // A new session object (after the code is confirmed) is checked again.
  }, [user]);
  if (!supabase || !user) return "ok";
  return state.id === user.id ? state.value : "checking";
}

/** Second step of sign-in for profiles with two-factor sign-in turned on. */
export function MfaChallenge({ onLogout }: { onLogout: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    if (!CODE_PATTERN.test(code)) return setError("Кодът е от 6 цифри.");
    setBusy(true);
    setError("");
    try {
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      const factor = data?.totp[0];
      if (listError || !factor) {
        setError(
          isAuthRetryableFetchError(listError)
            ? NO_CONNECTION
            : "Не открихме приложение за кодове към профила.",
        );
        return;
      }
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code,
      });
      if (error) {
        setCode("");
        setError(
          isAuthRetryableFetchError(error)
            ? NO_CONNECTION
            : "Кодът не е верен или е изтекъл. Въведете новия код.",
        );
      }
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="security-screen">
      <section className="security-card">
        <span className="security-icon" aria-hidden="true">
          <Smartphone size={22} />
        </span>
        <h1>Код за вход</h1>
        <p className="muted">
          Отворете Google Authenticator (или друго приложение за кодове) и
          въведете 6-цифрения код за FactoryMind.
        </p>
        <form noValidate onSubmit={submit} className="security-form">
          <input
            className="security-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Код от 6 цифри"
            placeholder="000000"
            autoFocus
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
          />
          {error && (
            <div role="alert">
              <Note tone="error">{error}</Note>
            </div>
          )}
          <button className="button primary full" disabled={busy}>
            <ShieldCheck size={15} /> Потвърди
          </button>
          <button
            type="button"
            className="button subtle full"
            onClick={onLogout}
          >
            <LogOut size={15} /> Изход
          </button>
        </form>
      </section>
    </main>
  );
}

interface Enrollment {
  factorId: string;
  qr: string;
  secret: string;
}

/** Turns two-factor sign-in on or off for the signed-in profile. */
export function TwoFactorSettings({ compact = false }: { compact?: boolean }) {
  const [factorId, setFactorId] = useState<string | null | undefined>();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function refresh() {
    if (!supabase) return;
    const { data, error } = await supabase.auth.mfa.listFactors();
    // Not "off": nobody should read that from a failed answer.
    if (error) setError("Състоянието на двуфакторния вход не се зареди.");
    else setFactorId(data.totp[0]?.id ?? null);
  }
  useEffect(() => {
    void refresh();
  }, []);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
    } catch (e) {
      setError((e as Error).message || NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      if (!supabase) return;
      // Clear an earlier unfinished setup so a fresh QR code can be issued.
      const { data: existing } = await supabase.auth.mfa.listFactors();
      for (const factor of existing?.all ?? [])
        if (factor.status === "unverified")
          await supabase.auth.mfa.unenroll({ factorId: factor.id });
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "FactoryMind",
        issuer: "FactoryMind",
      });
      if (error || !data)
        throw Error("Не успяхме да започнем настройката. Опитайте отново.");
      setCode("");
      setEnrollment({
        factorId: data.id,
        qr: data.totp.qr_code,
        secret: data.totp.secret,
      });
    });

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!enrollment) return;
    if (!CODE_PATTERN.test(code)) return setError("Кодът е от 6 цифри.");
    void run(async () => {
      if (!supabase) return;
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollment.factorId,
        code,
      });
      if (error)
        throw Error(
          isAuthRetryableFetchError(error)
            ? NO_CONNECTION
            : "Кодът не е верен. Въведете новия код от приложението.",
        );
      setEnrollment(null);
      unlock("two-factor");
      setMessage("Двуфакторният вход е включен. При следващ вход ще искаме код.");
      await refresh();
    });
  };

  const turnOff = () =>
    run(async () => {
      if (!supabase || !factorId) return;
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error)
        throw Error(
          "Не успяхме да изключим двуфакторния вход. Излезте, влезте отново с код и опитайте пак.",
        );
      setMessage("Двуфакторният вход е изключен.");
      await refresh();
    });

  const body = (
    <div className="two-factor">
      {factorId === undefined ? (
        error ? (
          <button
            className="button subtle"
            disabled={busy}
            onClick={() => void run(refresh)}
          >
            Провери пак
          </button>
        ) : (
          <p className="muted">Проверка…</p>
        )
      ) : factorId ? (
        <div className="two-factor-on">
          <span className="security-badge on">
            <ShieldCheck size={14} /> Включен
          </span>
          <p className="muted">
            При всеки вход след паролата искаме код от приложението на телефона
            ви.
          </p>
          <button
            className="button ghost-danger"
            disabled={busy}
            onClick={() => {
              if (
                confirmTranslated(
                  "Да изключа ли двуфакторния вход? После за вход ще стига само паролата.",
                )
              )
                void turnOff();
            }}
          >
            <Trash2 size={15} /> Изключи
          </button>
        </div>
      ) : enrollment ? (
        <form noValidate onSubmit={confirm} className="two-factor-setup">
          <ol>
            <li>
              Инсталирайте Google Authenticator, Microsoft Authenticator или
              друго приложение за кодове.
            </li>
            <li>В приложението изберете „Добави“ и сканирайте кода.</li>
            <li>Въведете 6-цифрения код, който се появи.</li>
          </ol>
          <div className="two-factor-qr">
            <img src={enrollment.qr} alt="QR код за приложението за кодове" />
            <small>
              Не можете да сканирате? Въведете ключа ръчно:
              <code>{enrollment.secret}</code>
            </small>
          </div>
          <input
            className="security-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Код от 6 цифри"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
          />
          <div className="company-actions">
            <button className="button primary" disabled={busy}>
              <ShieldCheck size={15} /> Потвърди и включи
            </button>
            <button
              type="button"
              className="button subtle"
              disabled={busy}
              onClick={() => {
                setEnrollment(null);
                setError("");
              }}
            >
              Отказ
            </button>
          </div>
        </form>
      ) : (
        <div className="two-factor-off">
          <span className="security-badge">Изключен</span>
          <p className="muted">
            Освен паролата, при вход ще искаме и код, който се сменя на всеки 30
            секунди в приложение на телефона ви. Дори някой да научи паролата,
            не може да влезе без телефона.
          </p>
          <button
            className="button primary"
            disabled={busy}
            onClick={() => void start()}
          >
            <Smartphone size={15} /> Включи двуфакторен вход
          </button>
        </div>
      )}
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
      {message && (
        <div role="status">
          <Note>{message}</Note>
        </div>
      )}
    </div>
  );
  return compact ? body : <Panel title="Двуфакторен вход">{body}</Panel>;
}
