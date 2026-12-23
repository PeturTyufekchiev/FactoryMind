import { useEffect, useState, useSyncExternalStore } from "react";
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
        {seconds === null ? (
          info.kind === "email" ? (
            "Опитайте отново по-късно. Лимитът се освобождава до един час."
          ) : (
            "Опитайте отново след няколко минути."
          )
        ) : seconds > 0 ? (
          <>
            Опитайте отново след{" "}
            <b data-testid="signup-cooldown">{formatCooldown(seconds)}</b>.
          </>
        ) : (
          "Можете да опитате отново."
        )}
      </Note>
    </div>
  );
}
