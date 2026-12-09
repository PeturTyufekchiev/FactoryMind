// Supabase Edge Function (Deno). Sends the platform owner one summary email when
// companies are waiting for approval, at most once per scheduled run, then marks
// them as notified so the same company is announced only once.
//
// Secrets (Supabase → Edge Functions → Secrets), entered by the project owner:
//   RESEND_API_KEY          key from resend.com
//   PLATFORM_NOTIFY_EMAIL   where the summary goes (the Resend account address
//                           while no sending domain is verified)
//   NOTIFY_CRON_SECRET      random string; the scheduler sends it in a header
//   APP_URL                 address of the app, for the link in the email
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

interface PendingCompany {
  id: string;
  profile: { name?: string; sector?: string; product?: string };
  created_at: string;
  owner_notified_at: string | null;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function summaryEmail(all: PendingCompany[], fresh: PendingCompany[], appUrl: string) {
  const rows = all
    .map((c) => {
      const name = escapeHtml(c.profile.name ?? "Без име");
      const detail = escapeHtml(
        [c.profile.sector, c.profile.product].filter(Boolean).join(" · "),
      );
      const isNew = fresh.some((f) => f.id === c.id) ? " <b>(нова)</b>" : "";
      return `<li>${name}${isNew}${detail ? ` — ${detail}` : ""}</li>`;
    })
    .join("");
  return {
    subject: `FactoryMind: ${all.length} ${all.length === 1 ? "фирма чака" : "фирми чакат"} одобрение`,
    html: `<p>Здравейте,</p>
<p>${all.length === 1 ? "Една фирма чака" : `${all.length} фирми чакат`} одобрение във FactoryMind:</p>
<ul>${rows}</ul>
<p><a href="${escapeHtml(appUrl)}">Отворете конзолата на платформата</a>, за да ги одобрите или откажете.</p>`,
  };
}

Deno.serve(async (request) => {
  const secret = Deno.env.get("NOTIFY_CRON_SECRET");
  if (!secret || request.headers.get("x-cron-secret") !== secret)
    return new Response("Forbidden", { status: 403 });

  const resendKey = Deno.env.get("RESEND_API_KEY");
  const recipient = Deno.env.get("PLATFORM_NOTIFY_EMAIL");
  if (!resendKey || !recipient)
    return new Response("Email is not configured", { status: 500 });

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  const { data, error } = await db
    .from("business_workspaces")
    .select("id,profile,created_at,owner_notified_at")
    .eq("approval_status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) return new Response(error.message, { status: 500 });

  const all = (data ?? []) as PendingCompany[];
  const fresh = all.filter((c) => !c.owner_notified_at);
  // Only new requests trigger an email; the email still lists everything waiting.
  if (!fresh.length) return Response.json({ sent: false, waiting: all.length });

  const { subject, html } = summaryEmail(
    all,
    fresh,
    Deno.env.get("APP_URL") ?? "https://factorymind-2xcw.onrender.com",
  );
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: Deno.env.get("NOTIFY_FROM") ?? "FactoryMind <onboarding@resend.dev>",
      to: [recipient],
      subject,
      html,
    }),
  });
  if (!sent.ok)
    return new Response(`Resend refused: ${await sent.text()}`, { status: 502 });

  const marked = await db
    .from("business_workspaces")
    .update({ owner_notified_at: new Date().toISOString() })
    .in("id", fresh.map((c) => c.id));
  if (marked.error) return new Response(marked.error.message, { status: 500 });

  return Response.json({ sent: true, waiting: all.length, new: fresh.length });
});
