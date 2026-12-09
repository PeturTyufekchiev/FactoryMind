/**
 * Checks a new password against the public list of leaked passwords
 * (Have I Been Pwned) with k-anonymity: only the first 5 characters of the
 * password's SHA-1 hash leave the browser, never the password itself. The
 * response lists every leaked hash with that prefix and is matched here.
 */
const RANGE_URL = "https://api.pwnedpasswords.com/range/";

export const LEAKED_PASSWORD_MESSAGE =
  "Тази парола се среща в публични списъци с изтекли пароли. Изберете друга.";

async function sha1Hex(text: string) {
  const digest = await crypto.subtle.digest(
    "SHA-1",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase();
}

/** How many times a hash suffix appears in a range response (0 if absent). */
export function leakCount(rangeBody: string, suffix: string) {
  const wanted = suffix.toUpperCase();
  for (const line of rangeBody.split("\n")) {
    const [hash, count] = line.trim().split(":");
    if (hash?.toUpperCase() === wanted) return Number(count) || 0;
  }
  return 0;
}

/**
 * True when the password is known to be leaked, false when it is not, and null
 * when the check could not run (offline, blocked): sign-up is then not held back.
 */
export async function isPasswordLeaked(
  password: string,
  timeoutMs = 4000,
): Promise<boolean | null> {
  try {
    const hash = await sha1Hex(password);
    const response = await fetch(RANGE_URL + hash.slice(0, 5), {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    return leakCount(await response.text(), hash.slice(5)) > 0;
  } catch {
    return null;
  }
}
