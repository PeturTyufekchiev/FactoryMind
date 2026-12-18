// Supabase Edge Function (Deno), run by the scheduler. Two jobs:
// 1. Sends the platform owner one summary email when new companies are waiting
//    for approval, then marks them so each company is announced only once.
// 2. Tells a company's owner when the company is approved, rejected, suspended or
//    restored (queued by a database trigger in company_notices). Resend delivers
//    to other people only from a verified domain, so this part runs only when
//    NOTIFY_FROM is set to an address on that domain; until then notices wait.
//
// Secrets (Supabase → Edge Functions → Secrets), entered by the project owner:
//   RESEND_API_KEY          key from resend.com
//   PLATFORM_NOTIFY_EMAIL   where the summary goes (the Resend account address
//                           while no sending domain is verified)
//   NOTIFY_CRON_SECRET      random string; the scheduler sends it in a header
//   APP_URL                 address of the app, for the link in the email
//   NOTIFY_FROM             optional sender on a domain verified in Resend,
//                           e.g. "FactoryMind <no-reply@example.com>"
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

interface CompanyNotice {
  id: number;
  status: "approved" | "rejected";
  previous_status: string;
  note: string | null;
  recipient: string | null;
  company: string;
}

function noticeEmail(notice: CompanyNotice, appUrl: string) {
  const name = escapeHtml(notice.company || "вашата фирма");
  const link = `<p><a href="${escapeHtml(appUrl)}">Отворете FactoryMind</a></p>`;
  const reason = notice.note
    ? `<p>Причина: ${escapeHtml(notice.note)}</p>`
    : "";
  if (notice.status === "approved")
    return notice.previous_status === "pending"
      ? {
          subject: `FactoryMind: ${notice.company} е одобрена`,
          html: `<p>Здравейте,</p><p>Фирмата <b>${name}</b> е одобрена. Вече можете да работите във FactoryMind и да каните колеги.</p>${link}`,
        }
      : {
          subject: `FactoryMind: достъпът на ${notice.company} е възстановен`,
          html: `<p>Здравейте,</p><p>Достъпът на <b>${name}</b> до FactoryMind е възстановен. Данните ви са запазени.</p>${link}`,
        };
  return notice.previous_status === "pending"
    ? {
        subject: `FactoryMind: заявката за ${notice.company} не е одобрена`,
        html: `<p>Здравейте,</p><p>Заявката за <b>${name}</b> не е одобрена.</p>${reason}<p>Можете да коригирате данните и да подадете заявката отново.</p>${link}`,
      }
    : {
        subject: `FactoryMind: достъпът на ${notice.company} е спрян`,
        html: `<p>Здравейте,</p><p>Достъпът на <b>${name}</b> до FactoryMind е спрян. Данните ви не са изтрити.</p>${reason}${link}`,
      };
}

async function sendEmail(
  key: string,
  from: string,
  to: string,
  email: { subject: string; html: string },
) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], ...email }),
  });
  return response.ok ? null : `Resend refused: ${await response.text()}`;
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

// Digests have equal length, so the comparison time says nothing about the secret.
async function sameSecret(given: string, expected: string) {
  const [a, b] = await Promise.all(
    [given, expected].map(async (text) =>
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
      ),
    ),
  );
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

Deno.serve(async (request) => {
  const secret = Deno.env.get("NOTIFY_CRON_SECRET");
  if (
    !secret ||
    !(await sameSecret(request.headers.get("x-cron-secret") ?? "", secret))
  )
    return new Response("Forbidden", { status: 403 });

  const resendKey = Deno.env.get("RESEND_API_KEY");
  const recipient = Deno.env.get("PLATFORM_NOTIFY_EMAIL");
  if (!resendKey || !recipient)
    return new Response("Email is not configured", { status: 500 });

  const appUrl = Deno.env.get("APP_URL") ?? "https://factorymind-2xcw.onrender.com";
  const verifiedFrom = Deno.env.get("NOTIFY_FROM");
  const from = verifiedFrom ?? "FactoryMind <onboarding@resend.dev>";
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // 1. Summary to the platform owner.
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
  if (fresh.length) {
    const failed = await sendEmail(
      resendKey,
      from,
      recipient,
      summaryEmail(all, fresh, appUrl),
    );
    if (failed) return new Response(failed, { status: 502 });
    const marked = await db
      .from("business_workspaces")
      .update({ owner_notified_at: new Date().toISOString() })
      .in("id", fresh.map((c) => c.id));
    if (marked.error) return new Response(marked.error.message, { status: 500 });
  }

  // 2. Decisions to company owners, only from a verified sending domain.
  let notices = 0;
  const noticeErrors: string[] = [];
  if (verifiedFrom) {
    const queued = await db
      .from("company_notices")
      .select("id,status,previous_status,note,recipient,company")
      .is("sent_at", null)
      .order("created_at", { ascending: true })
      .limit(50);
    if (queued.error) noticeErrors.push(queued.error.message);
    for (const notice of (queued.data ?? []) as CompanyNotice[]) {
      // A notice without an address cannot be sent; mark it so it does not block.
      const failed = notice.recipient
        ? await sendEmail(resendKey, verifiedFrom, notice.recipient, noticeEmail(notice, appUrl))
        : null;
      if (failed) {
        noticeErrors.push(failed);
        continue;
      }
      const marked = await db
        .from("company_notices")
        .update({ sent_at: new Date().toISOString() })
        .eq("id", notice.id);
      if (marked.error) noticeErrors.push(marked.error.message);
      else if (notice.recipient) notices++;
    }
  }

  return Response.json({
    sent: fresh.length > 0,
    waiting: all.length,
    new: fresh.length,
    notices,
    noticesWaitForDomain: !verifiedFrom,
    noticeErrors,
  });
});
