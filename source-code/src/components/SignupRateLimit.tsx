import { useEffect, useState, useSyncExternalStore } from "react";
import { Clock3 } from "lucide-react";
import {
  cooldownSeconds,
  formatCooldown,
  rateLimitSnapshot,
  subscribeRateLimit,
} from "../lib/auth-rate-limit";
import { Note } from "./ui";
export function useSignupRateLimit() {
  const info = useSyncExternalStore(
    subscribeRateLimit,
    rateLimitSnapshot,
    () => null,
  );
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (info?.retryAt == null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [info]);
  return { info, seconds: cooldownSeconds(info, now) };
}
export function SignupRateLimit({
  info,
  seconds,
}: ReturnType<typeof useSignupRateLimit>) {
  if (!info) return null;
  return (
    <div className="signup-rate-limit" role="status">
      <Note tone="warning">
        <strong>
          <Clock3 size={15} />{" "}
          {info.kind === "email"
            ? "Достигнат лимит за потвърждаващи имейли"
            : "Временно ограничение за регистрации"}
        </strong>
        {seconds !== null ? (
          <p>
            {seconds > 0 ? (
              <>
                Опитайте отново след{" "}
                <b data-testid="signup-cooldown">{formatCooldown(seconds)}</b>.
                Времето е върнато от сървъра.
              </>
            ) : (
              <>
                Посоченото от сървъра изчакване приключи. Можете да опитате
                отново.
              </>
            )}
          </p>
        ) : (
          <p>
            {info.kind === "email"
              ? "Вграденият доставчик на Supabase допуска 2 имейла за 60 минути общо за проекта."
              : "Сървърът временно ограничава броя заявки."}{" "}
            Точното оставащо време не е върнато от сървъра; не можем да покажем
            достоверно обратно броене.
          </p>
        )}
        {info.kind === "email" && (
          <p>
            За създаване на тестовите профили без регистрационен имейл: Supabase
            → Authentication → Users → Add user → Create a new user. Въведете
            паролата лично там.
          </p>
        )}
      </Note>
    </div>
  );
}
