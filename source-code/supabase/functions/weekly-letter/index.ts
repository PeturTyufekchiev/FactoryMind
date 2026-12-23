// Supabase Edge Function (Deno), called by the scheduler on Monday mornings.
// Sends each administrator one letter about the past week of their company.
// A letter is noted before it is sent and the note is taken back when Brevo
// refuses, so running it again sends only what is still missing.
//
// Brevo is free up to 300 letters a day and needs no own domain; then it shows
// its own technical sender address. With a verified domain it shows LETTER_FROM.
//
// Secrets (Supabase → Edge Functions → Secrets), entered by the project owner:
//   BREVO_API_KEY       key from brevo.com
//   LETTER_FROM         a sender address confirmed in Brevo
//   NOTIFY_CRON_SECRET  the same value as for notify-pending-companies
//   APP_URL             address of the app, for the links in the letter
// letter.js is built from src/domain/weekly-letter.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { letterWeek, weeklyLetter } from "./letter.js";

interface Recipient {
  workspace_id: string;
  user_id: string;
  email: string;
  company: string;
  oee: string;
  stops: string | null;
}

// Digests have equal length, so the comparison time says nothing about the secret.
async function sameSecret(given: string, expected: string) {
  const [a, b] = await Promise.all(
    [given, expected].map(async (text) =>
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
    ),
  );
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

Deno.serve(async (request) => {
  const secret = Deno.env.get("NOTIFY_CRON_SECRET");
  if (!secret || !(await sameSecret(request.headers.get("x-cron-secret") ?? "", secret)))
    return new Response("Forbidden", { status: 403 });
  const key = Deno.env.get("BREVO_API_KEY");
  const from = Deno.env.get("LETTER_FROM");
  if (!key || !from) return new Response("Email is not configured", { status: 500 });
  const appUrl = Deno.env.get("APP_URL") ?? "https://factorymind-2xcw.onrender.com";
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const week = letterWeek();
  const { data, error } = await db.rpc("weekly_letter_recipients", { p_week: week.from });
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0;
  const problems: string[] = [];
  for (const r of (data ?? []) as Recipient[]) {
    const note = { workspace_id: r.workspace_id, user_id: r.user_id, week: week.from };
    let refused = 0;
    let noted = false;
    try {
      const letter = weeklyLetter({ ...r, week, appUrl });
      if (!letter) continue;
      const { error: taken } = await db.from("weekly_letters").insert(note);
      if (taken) {
        if (taken.code !== "23505") problems.push(taken.message);
        continue;
      }
      noted = true;
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "FactoryMind", email: from },
          to: [{ email: r.email }],
          subject: letter.subject,
          htmlContent: letter.html,
        }),
      });
      if (response.ok) {
        sent++;
        continue;
      }
      refused = response.status;
      problems.push(`Brevo ${refused}: ${await response.text()}`);
    } catch (e) {
      problems.push(`${r.workspace_id}: ${(e as Error).message}`);
    }
    if (noted) {
      const { error: kept } = await db.from("weekly_letters").delete().match(note);
      if (kept) problems.push(kept.message);
    }
    // Wrong key or the day's 300 are used up: the next run continues from here.
    if ([401, 402, 429].includes(refused)) break;
  }
  return Response.json({ week, sent, problems });
});
