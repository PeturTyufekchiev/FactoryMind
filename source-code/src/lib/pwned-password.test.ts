import { afterEach, describe, expect, it, vi } from "vitest";
import { isPasswordLeaked, leakCount } from "./pwned-password";

// SHA-1 of "password" is 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8.
const suffix = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

describe("leaked password check", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("finds a suffix in a range response, ignoring padding rows", () => {
    const body = `0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${suffix}:9659365\r\nFFFF0000000000000000000000000000000:0`;
    expect(leakCount(body, suffix)).toBe(9659365);
    expect(leakCount(body, "ABC")).toBe(0);
  });

  it("sends only the 5-character hash prefix", async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(`${suffix}:3`));
    vi.stubGlobal("fetch", fetchMock);
    await expect(isPasswordLeaked("password")).resolves.toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://api.pwnedpasswords.com/range/5BAA6",
    );
  });

  it("does not block when the service cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(Error("offline"))));
    await expect(isPasswordLeaked("password")).resolves.toBeNull();
  });
});
