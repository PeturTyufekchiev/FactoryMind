export interface AuthRateLimit {
  kind: "email" | "requests";
  receivedAt: number;
  retryAt: number | null;
}
const subscribers = new Set<() => void>();
let latest: AuthRateLimit | null = null;
export function parseRetryAfter(
  value: string | null,
  now = Date.now(),
): number | null {
  if (!value?.trim()) return null;
  const text = value.trim();
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const seconds = Number(text);
    return Number.isFinite(seconds) ? now + Math.ceil(seconds) * 1000 : null;
  }
  const date = Date.parse(text);
  return Number.isFinite(date) && date >= now ? date : null;
}
export function rateLimitSnapshot() {
  return latest;
}
export function subscribeRateLimit(callback: () => void) {
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}
function publish(info: AuthRateLimit | null) {
  latest = info;
  for (const listener of subscribers) listener();
}
export async function observeSignupResponse(
  response: Response,
  now = Date.now(),
) {
  if (response.ok) {
    publish(null);
    return;
  }
  if (response.status !== 429) return;
  let code = "";
  try {
    const body = await response.clone().json();
    code = String(body.code ?? body.error_code ?? "");
  } catch {
    /* A rate-limited gateway may return non-JSON. */
  }
  publish({
    kind: code === "over_email_send_rate_limit" ? "email" : "requests",
    receivedAt: now,
    retryAt: parseRetryAfter(response.headers.get("Retry-After"), now),
  });
}
// Keep Supabase's normal transport and payload handling. Never inspect or log request bodies.
export async function authFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  if (/\/auth\/v1\/signup(?:\?|$)/.test(url))
    await observeSignupResponse(response);
  return response;
}
export function cooldownSeconds(info: AuthRateLimit | null, now = Date.now()) {
  return info?.retryAt == null
    ? null
    : Math.max(0, Math.ceil((info.retryAt - now) / 1000));
}
export function formatCooldown(seconds: number) {
  const value = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}
