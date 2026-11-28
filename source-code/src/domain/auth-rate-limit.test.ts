import { describe, it, expect } from "vitest";
import {
  parseRetryAfter,
  observeSignupResponse,
  rateLimitSnapshot,
  cooldownSeconds,
  formatCooldown,
} from "../lib/auth-rate-limit";
describe("honest signup rate-limit feedback", () => {
  it("parses server seconds and HTTP dates, without inventing missing reset times", () => {
    const now = Date.UTC(2026, 10, 25, 0, 0);
    expect(parseRetryAfter("90", now)).toBe(now + 90000);
    expect(parseRetryAfter("Wed, 25 Nov 2026 00:02:00 GMT", now)).toBe(
      now + 120000,
    );
    expect(parseRetryAfter(null, now)).toBeNull();
    expect(parseRetryAfter("not a time", now)).toBeNull();
  });
  it("distinguishes the email quota, and enables retry after a reported countdown expires", async () => {
    await observeSignupResponse(
      new Response(
        JSON.stringify({ error_code: "over_email_send_rate_limit" }),
        { status: 429, headers: { "Retry-After": "65" } },
      ),
      1000,
    );
    expect(rateLimitSnapshot()?.kind).toBe("email");
    expect(cooldownSeconds(rateLimitSnapshot(), 2000)).toBe(64);
    expect(formatCooldown(64)).toBe("1:04");
    expect(cooldownSeconds(rateLimitSnapshot(), 70000)).toBe(0);
  });
  it("leaves exact time unknown when the provider supplies no Retry-After", async () => {
    await observeSignupResponse(
      new Response(JSON.stringify({ code: "over_email_send_rate_limit" }), {
        status: 429,
      }),
      1000,
    );
    expect(cooldownSeconds(rateLimitSnapshot(), 2000)).toBeNull();
    await observeSignupResponse(new Response("{}", { status: 200 }));
    expect(rateLimitSnapshot()).toBeNull();
  });
});
