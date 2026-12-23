import { useState, type InputHTMLAttributes } from "react";
import { CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import { PASSWORD_RULES } from "../domain/password";

/** Password input with a show/hide button. */
export function PasswordInput(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">,
) {
  const [shown, setShown] = useState(false);
  return (
    <span className="password-input">
      <input {...props} type={shown ? "text" : "password"} />
      <button
        type="button"
        className="password-toggle"
        aria-label={shown ? "Скрий паролата" : "Покажи паролата"}
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
      >
        {shown ? <EyeOff key="hide" size={16} /> : <Eye key="show" size={16} />}
      </button>
    </span>
  );
}

/** The password rules as a live list with a strength bar; a met rule draws its tick. */
export function PasswordChecklist({
  id,
  password,
}: {
  id: string;
  password: string;
}) {
  const met = PASSWORD_RULES.filter((rule) => rule.test(password)).length;
  return (
    <div id={id} className={`password-checklist ${password ? "started" : ""}`}>
      <div className="password-strength" data-level={met} aria-hidden="true">
        {PASSWORD_RULES.map((rule, i) => (
          <i key={rule.id} className={i < met ? "on" : ""} />
        ))}
      </div>
      <ul>
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.test(password);
          return (
            <li key={rule.id} className={ok ? "met" : ""}>
              {ok ? <CheckCircle2 size={14} /> : <Circle size={14} />}
              <span>{rule.label}</span>
              <span className="sr-only">
                {ok ? " — изпълнено" : " — не е изпълнено"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
