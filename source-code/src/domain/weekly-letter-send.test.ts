import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { beforeEach, expect, it, vi } from "vitest";
// @ts-expect-error plain JavaScript without types
import * as letterModule from "../../supabase/functions/weekly-letter/letter.js";
import { emptyShift, shiftsCsv } from "./manual-entry";

// The server function itself, with a pretend server, database and mail service.
const last = letterModule.letterWeek().to as string;
const oee = shiftsCsv([{ ...emptyShift(), date: last, shift: "A", plannedMinutes: 480, speed: 10, total: 4500, good: 4400, unplannedStopMinutes: 20 }]);
const people = ["u1", "u2"].map((user_id) => ({ workspace_id: "w", user_id, email: `${user_id}@example.invalid`, company: "Стъкло", oee, stops: null }));
const noted = new Set<string>();
const db = {
  rpc: async () => ({ data: people, error: null }),
  from: () => ({
    insert: async ({ user_id }: { user_id: string }) => {
      if (noted.has(user_id)) return { error: { code: "23505", message: "duplicate" } };
      noted.add(user_id);
      return { error: null };
    },
    delete: () => ({ match: async ({ user_id }: { user_id: string }) => (noted.delete(user_id), { error: null }) }),
  }),
};
let handle: (r: Request) => Promise<Response>;
const source = stripTypeScriptTypes(readFileSync("supabase/functions/weekly-letter/index.ts", "utf8")).replace(/^import .*$/gm, "");
const env: Record<string, string> = { NOTIFY_CRON_SECRET: "test-only", BREVO_API_KEY: "test-only", LETTER_FROM: "from@example.invalid" };
new Function("Deno", "createClient", "letterWeek", "weeklyLetter", source)(
  { env: { get: (k: string) => env[k] }, serve: (h: typeof handle) => (handle = h) },
  () => db, letterModule.letterWeek, letterModule.weeklyLetter,
);
const run = async (mail: () => Promise<Response>, secret = "test-only") => {
  const post = vi.fn(mail);
  vi.stubGlobal("fetch", post);
  const response = await handle(new Request("http://test.invalid", { method: "POST", headers: { "x-cron-secret": secret } }));
  vi.unstubAllGlobals();
  return { status: response.status, posted: post.mock.calls as unknown as [string, RequestInit][], body: response.ok ? await response.json() : null };
};
beforeEach(() => noted.clear());

it("sends each person one letter, and nothing on the second run", async () => {
  const first = await run(async () => new Response("{}", { status: 201 }));
  expect(first.body).toMatchObject({ sent: 2, problems: [] });
  expect(JSON.parse(first.posted[0][1].body as string)).toMatchObject({ to: [{ email: "u1@example.invalid" }], sender: { email: "from@example.invalid" } });
  const second = await run(async () => new Response("{}", { status: 201 }));
  expect([second.posted.length, second.body.sent]).toEqual([0, 0]);
});

it("keeps a letter for the next run when the mail service refuses or cannot be reached", async () => {
  for (const mail of [async () => new Response("bad", { status: 400 }), async () => { throw Error("network"); }]) {
    const { posted, body } = await run(mail);
    expect([posted.length, body.sent, body.problems.length, noted.size]).toEqual([2, 0, 2, 0]);
  }
});

it("stops at a wrong key and turns strangers away", async () => {
  const { posted } = await run(async () => new Response("key", { status: 401 }));
  expect([posted.length, noted.size]).toEqual([1, 0]);
  const stranger = await run(async () => new Response("{}"), "guess");
  expect([stranger.status, stranger.posted.length]).toEqual([403, 0]);
});
