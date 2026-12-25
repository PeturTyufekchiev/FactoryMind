import { useMedia } from "../lib/use-media";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  isAuthRetryableFetchError,
  type AuthError,
  type User,
} from "@supabase/supabase-js";
import { Factory, LockKeyhole, LoaderCircle } from "lucide-react";
import { showOnyx } from "../domain/appearance";
import { prefersReducedMotion } from "../lib/motion";
import { rateLimitSnapshot } from "../lib/auth-rate-limit";
import { SignupRateLimit, useSignupRateLimit } from "./SignupRateLimit";
import { Field, Note, Panel } from "./ui";
import { checkPassword, supabase } from "../lib/auth";
import { LegalLink } from "./Legal";
import { NO_CONNECTION, PasswordResetRequest } from "./SecurityForms";
import { LEAKED_PASSWORD_MESSAGE, isPasswordLeaked } from "../lib/pwned-password";
import {
  MIN_PASSWORD_LENGTH,
  WEAK_PASSWORD_MESSAGE,
  validateNewPassword,
} from "../domain/password";
import { LEGAL_PAGES, TERMS_VERSION } from "../domain/terms";
import { PasswordChecklist, PasswordInput } from "./PasswordFields";

export const FACTORY_CODE =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Factory size={22} strokeWidth={1.7} />
      </span>
      <div>
        factory<span>mind</span>
        <small>PRODUCTION INTELLIGENCE</small>
      </div>
    </div>
  );
}
function authFailure(
  error: AuthError,
  action: "login" | "signup" | "password",
  code = error.code,
) {
  if (isAuthRetryableFetchError(error)) return NO_CONNECTION;
  if (code === "weak_password") return WEAK_PASSWORD_MESSAGE;
  if (code === "same_password")
    return "Новата парола трябва да е различна от текущата.";
  if (code === "over_email_send_rate_limit")
    return "Достигнат е лимитът за изпращане на потвърждаващи имейли.";
  if (code === "over_request_rate_limit")
    return "Твърде много заявки. Изчакайте малко и опитайте отново.";
  if (code === "email_not_confirmed")
    return "Имейлът още не е потвърден. Отворете линка от писмото, което ви изпратихме, и опитайте отново.";
  if (code === "signup_disabled")
    return "Създаването на нови акаунти временно е изключено.";
  if (
    action === "signup" &&
    (code === "user_already_exists" ||
      code === "email_exists" ||
      /user already registered|already exists/i.test(error.message))
  )
    return "Този имейл вече има профил. Изберете „Вход“ и използвайте съществуващата парола.";
  if (action === "login")
    return "Неуспешен вход. Проверете имейла и паролата.";
  if (action === "signup")
    return "Неуспешна регистрация. Проверете въведените данни или използвайте вход.";
  return "Неуспешна смяна. Проверете текущата парола. Ако сесията е изтекла, влезте отново.";
}
/** From this width the line stands on its own panel, whose colour is baked into the wide film. */
const WIDE = "(min-width: 901px)";
export function Login({
  error,
  user,
  onLogout,
}: {
  error: string;
  user: User | null;
  onLogout: () => void;
}) {
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const wide = useMedia(WIDE);
  const film = `/machines/login-line-run${wide ? "" : "-small"}.mp4`;
  const [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState("");
  const [localError, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  // Address still waiting for its confirmation email, so it can be sent again.
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [intent, setIntent] = useState("owner"),
    [workspaceName, setWorkspaceName] = useState(""),
    [workspaceCode, setWorkspaceCode] = useState("");
  const signup = mode === "signup";
  useLayoutEffect(showOnyx, []);
  const card = useRef<HTMLDivElement>(null),
    cardTop = useRef(0);
  // The centred form changes height with the mode: it glides to its new place instead of jumping.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el || !cardTop.current || prefersReducedMotion()) return;
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
    el.animate(
      { transform: [`translateY(${cardTop.current - el.offsetTop}px)`, "none"] },
      { duration: 480, easing },
    );
    el.querySelector("form")?.animate({ opacity: [0, 1] }, { duration: 480, easing });
  }, [mode]);
  const rateLimit = useSignupRateLimit();
  const signupBlocked =
    signup && rateLimit.seconds !== null && rateLimit.seconds > 0;
  function switchMode(next: "login" | "signup" | "reset") {
    cardTop.current = card.current?.offsetTop ?? 0;
    setMode(next);
    setUnconfirmed(null);
    setPassword("");
    setError("");
    setMessage("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || signupBlocked) return;
    setError("");
    setMessage("");
    setUnconfirmed(null);
    if (signup) {
      // Typed once: the eye in the field shows it, and a forgotten one can be reset.
      const issue = validateNewPassword(password);
      if (issue) {
        setError(issue);
        return;
      }
    }
    if (!event.currentTarget.reportValidity()) return;
    setBusy(true);
    try {
      if (signup) {
        if (await isPasswordLeaked(password)) {
          setError(LEAKED_PASSWORD_MESSAGE);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: name.trim(),
              ...(LEGAL_PAGES && { terms_version: TERMS_VERSION }),
              workspace_intent: intent,
              workspace_name:
                intent === "owner" ? workspaceName.trim() : undefined,
              workspace_code:
                intent === "join" ? workspaceCode.trim() : undefined,
            },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) {
          setError(
            authFailure(
              error,
              "signup",
              error.code ??
                (error.status === 429
                  ? rateLimitSnapshot()?.kind === "email"
                    ? "over_email_send_rate_limit"
                    : "over_request_rate_limit"
                  : undefined),
            ),
          );
          return;
        }
        setPassword("");
        // With a session the app opens by itself, on the page for the role.
        if (data.session) return;
        if (data.user && !data.user.email_confirmed_at) {
          switchMode("login");
          setUnconfirmed(email.trim());
          setMessage(
            "Изпратихме писмо за потвърждение. Отворете линка в него, после влезте с имейла и паролата си.",
          );
        } else {
          switchMode("login");
          setMessage("Профилът е създаден. Влезте с имейла и паролата си.");
        }
      } else {
        // Existing short passwords must remain usable so their owner can sign in and replace them.
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          if (error.code === "email_not_confirmed") setUnconfirmed(email.trim());
          setError(authFailure(error, "login"));
        }
      }
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }
  async function resendConfirmation() {
    if (!supabase || !unconfirmed || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: unconfirmed,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) setError(authFailure(error, "signup"));
      else
        setMessage("Изпратихме ново писмо. Проверете и папката за спам.");
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <div className="login-art">
        <Brand />
        <h1>
          Всяка минута
          <br />
          има значение.
        </h1>
        <p>
          Превърнете производствените данни в решения, които можете да
          обясните.
        </p>
        <div className="login-line" aria-hidden="true">
          <img
            src="/machines/login-line.webp"
            alt=""
            width={1720}
            height={1280}
            onLoad={(e) => (e.currentTarget.dataset.ready = "")}
          />
          {/* Covers the picture only once it really plays: a phone that blocks it (battery saver) keeps the picture. */}
          {!prefersReducedMotion() && (
            <video
              key={film}
              src={film}
              width={1720}
              height={1280}
              muted
              autoPlay
              loop
              playsInline
              onPlaying={(e) => (e.currentTarget.dataset.ready = "")}
            />
          )}
        </div>
      </div>
      <div className="login-form">
        <div ref={card}>
          <h2>
            {signup
              ? "Създайте своя профил."
              : mode === "reset"
                ? "Забравена парола."
                : "Добре дошли отново."}
          </h2>
          {(localError || error) && (
            <div role="alert">
              <Note tone="error">{localError || error}</Note>
            </div>
          )}
          {message && (
            <div role="status">
              <Note>{message}</Note>
            </div>
          )}
          {unconfirmed && !user && (
            <button
              type="button"
              className="button subtle full"
              disabled={busy}
              onClick={() => void resendConfirmation()}
            >
              Изпрати писмото за потвърждение отново
            </button>
          )}
          {signup && <SignupRateLimit {...rateLimit} />}
          {user ? (
            <button className="button primary full" onClick={onLogout}>
              Излез и влез с друг профил
            </button>
          ) : mode === "reset" ? (
            <PasswordResetRequest
              initialEmail={email}
              onBack={() => switchMode("login")}
            />
          ) : (
            <>
              <div className="segmented auth-switch">
                <button
                  type="button"
                  className={!signup ? "active" : ""}
                  onClick={() => switchMode("login")}
                >
                  Вход
                </button>
                <button
                  type="button"
                  className={signup ? "active" : ""}
                  onClick={() => switchMode("signup")}
                >
                  Създай акаунт
                </button>
              </div>
              <form noValidate onSubmit={submit}>
                {signup && (
                  <>
                    <Field label="Фирмен достъп">
                      <select
                        value={intent}
                        onChange={(e) => setIntent(e.target.value)}
                      >
                        <option value="owner">Създавам нова фирма</option>
                        <option value="join">Кандидатствам към фирма</option>
                        <option value="wait">Чакам покана</option>
                      </select>
                    </Field>
                    {intent === "owner" && (
                      <Field label="Име на фирмата">
                        <input
                          value={workspaceName}
                          maxLength={200}
                          required
                          onChange={(e) => setWorkspaceName(e.target.value)}
                        />
                      </Field>
                    )}
                    {intent === "join" && (
                      <Field label="Код на фабриката">
                        <input
                          value={workspaceCode}
                          required
                          pattern={FACTORY_CODE}
                          title="Кодът има 36 знака с тиретата. Копирайте го целия от писмото или от „Екип“."
                          onChange={(e) => setWorkspaceCode(e.target.value.trim())}
                        />
                      </Field>
                    )}
                  </>
                )}
                {signup && (
                  <Field label="Име">
                    <input
                      aria-label="Име"
                      autoComplete="name"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </Field>
                )}
                <Field
                  label="Имейл"
                  hint={
                    signup && intent === "wait"
                      ? "Поканата за фабрика се свързва с имейла на профила."
                      : undefined
                  }
                >
                  <input
                    aria-label="Имейл"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Field>
                <div className="login-password">
                  <Field label="Парола">
                    <PasswordInput
                      aria-label="Парола"
                      autoComplete={signup ? "new-password" : "current-password"}
                      minLength={signup ? MIN_PASSWORD_LENGTH : undefined}
                      aria-describedby={
                        signup ? "signup-password-hint" : undefined
                      }
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    {signup && (
                      <PasswordChecklist
                        id="signup-password-hint"
                        password={password}
                      />
                    )}
                  </Field>
                  {!signup && (
                    <button
                      type="button"
                      className="link-button forgot-password"
                      onClick={() => switchMode("reset")}
                    >
                      Забравена парола?
                    </button>
                  )}
                </div>
                {signup && LEGAL_PAGES && (
                  <label className="terms-check">
                    <input type="checkbox" required />
                    <span>
                      Приемам{" "}
                      <LegalLink page="terms">Общите условия</LegalLink>
                    </span>
                  </label>
                )}
                <button
                  type="submit"
                  className="button primary full"
                  disabled={busy || signupBlocked}
                >
                  {busy && <LoaderCircle size={16} className="spin" />}
                  {busy
                    ? "Обработване…"
                    : signupBlocked
                      ? "Изчакайте посоченото време"
                      : signup
                        ? "Създай профил"
                        : "Влез в FactoryMind"}
                </button>
              </form>
            </>
          )}
          {LEGAL_PAGES && (
            <p className="login-legal">
              <LegalLink page="terms">Общи условия</LegalLink>
              <LegalLink page="privacy">Политика за поверителност</LegalLink>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
export function PasswordChangeForm() {
  const [current, setCurrent] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setError("");
    setMessage("");
    const issue = validateNewPassword(password, confirmation);
    if (issue) {
      setError(issue);
      return;
    }
    if (!event.currentTarget.reportValidity()) return;
    if (password === current) {
      setError("Новата парола трябва да е различна от текущата.");
      return;
    }
    setBusy(true);
    try {
      const {
        data: { user },
        error: identityError,
      } = await supabase.auth.getUser();
      if (identityError || !user?.email) {
        setError("Сесията е изтекла. Влезте отново, за да смените паролата.");
        return;
      }
      // Reauthenticate even when Supabase's optional current-password setting is disabled.
      const wrong = await checkPassword(user.email, current);
      if (wrong) {
        setError(
          isAuthRetryableFetchError(wrong)
            ? NO_CONNECTION
            : "Текущата парола е неправилна или входът е временно недостъпен.",
        );
        return;
      }
      if (await isPasswordLeaked(password)) {
        setError(LEAKED_PASSWORD_MESSAGE);
        return;
      }
      const { error } = await supabase.auth.updateUser({
        password,
        current_password: current,
      });
      if (error) {
        setError(authFailure(error, "password"));
        return;
      }
      setCurrent("");
      setPassword("");
      setConfirmation("");
      setMessage(
        "Паролата е сменена успешно. При следващ вход използвайте новата парола.",
      );
    } catch {
      setError(NO_CONNECTION);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel id="password-settings" title="Смяна на парола">
      <p className="muted">
        Новата парола трябва да изпълни всички изисквания под полето.
        Въвеждайте паролите само тук.
      </p>
      <form noValidate onSubmit={submit}>
        <div className="form-grid">
          <Field label="Текуща парола">
            <input
              aria-label="Текуща парола"
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </Field>
          <Field label="Нова парола">
            <PasswordInput
              aria-label="Нова парола"
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              aria-describedby="change-password-hint"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <PasswordChecklist id="change-password-hint" password={password} />
          </Field>
          <Field label="Потвърдете новата парола">
            <input
              aria-label="Потвърдете новата парола"
              type="password"
              autoComplete="new-password"
              required
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </Field>
        </div>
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
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? (
            <LoaderCircle size={15} className="spin" />
          ) : (
            <LockKeyhole size={15} />
          )}{" "}
          {busy ? "Запазване…" : "Смени паролата"}
        </button>
      </form>
    </Panel>
  );
}
