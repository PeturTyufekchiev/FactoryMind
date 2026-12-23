import { losses, type LossKind } from "./analytics";
import { parseDowntime, parseOee } from "./data";
import { missingShifts, nameOf } from "./manual-entry";
import { weeklySummary } from "./weekly-summary";

// The Monday letter to a company's administrators, from the same calculations
// as the app. The server function uses the built copy:
//   node node_modules/vite/bin/vite.js build --config vite.letter.config.ts

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The last whole week before `now`, Monday to Sunday. */
export function letterWeek(now = new Date()) {
  const today = Date.parse(iso(now.getTime()));
  const monday = today - ((now.getUTCDay() + 6) % 7) * DAY;
  return { from: iso(monday - 7 * DAY), to: iso(monday - DAY) };
}

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
const number = (v: number, digits = 0) =>
  v.toLocaleString("bg-BG", { maximumFractionDigits: digits });
const percent = (v: number) => `${number(v * 100, 1)}%`;
const short = (date: string) => date.split("-").reverse().slice(0, 2).join(".");

const advice: Record<LossKind, [name: string, text: string]> = {
  stops: ["Престой", "Започнете от причината, която спира линията най-дълго."],
  speed: ["Бавна работа", "Линията работи под планираната си скорост. Проверете коя машина бави останалите."],
  scrap: ["Брак", "Вижте в кои смени бракът е най-голям."],
};

/** Null when there is nothing worth a letter: two weeks without a single shift. */
export function weeklyLetter({
  workspace_id,
  company,
  oee,
  stops,
  week,
  appUrl,
}: {
  workspace_id: string;
  company: string;
  oee: string;
  stops?: string | null;
  week: { from: string; to: string };
  appUrl: string;
}): { subject: string; html: string } | null {
  const all = parseOee(oee).data.filter((s) => s.date <= week.to);
  const shifts = all.filter((s) => s.date >= week.from);
  const recent = iso(Date.parse(week.from) - 7 * DAY);
  if (!all.some((s) => s.date >= recent)) return null;
  const period = `${short(week.from)} – ${short(week.to)}`;
  // The address names the factory: one person may run several.
  const address = (page: string) => escape(`${appUrl}/#${page}?workspace=${workspace_id}`);
  const link = (page: string, label: string) =>
    `<p style="margin:24px 0"><a href="${address(page)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1f1f21;color:#ffffff;text-decoration:none;font-weight:600">${label}</a></p>`;
  const letter = (subject: string, body: string) => ({
    subject: `${company}: ${subject}`,
    html: `<!doctype html><html lang="bg"><meta charset="utf-8"><body style="margin:0;padding:24px;background:#ffffff;color:#1f1f21;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Arial,sans-serif"><div style="max-width:520px;margin:0 auto"><p style="margin:0;color:#55555a">${escape(company)} · ${period}</p>${body}<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #dddddd;font-size:13px;color:#55555a">Получавате това писмо всеки понеделник, защото сте администратор на фабриката във FactoryMind. Спирате го от <a href="${address("settings")}" style="color:#1f1f21">Настройки → Моят профил</a>.</p></div></body></html>`,
  });
  if (!shifts.length)
    return letter(
      "миналата седмица няма въведени смени",
      `<h1 style="margin:8px 0 12px;font-size:26px;line-height:1.25">Миналата седмица няма въведени смени</h1><p style="margin:0">Без тях не може да се види къде губи линията. Три числа за смяна са достатъчни.</p>${link("data", "Въведи смяна")}`,
    );

  const s = weeklySummary(all, stops?.trim() ? parseDowntime(stops).data : [], week.to)!;
  const [worst] = losses(shifts);
  const [name, text] = advice[worst.kind];
  const missing = missingShifts(oee, new Date(Date.parse(week.to) + 1.5 * DAY), 7);
  const change =
    s.oeeChange === null
      ? ""
      : ` (${s.oeeChange > 0 ? "+" : ""}${number(s.oeeChange * 100, 1)} п.п. спрямо предишната седмица)`;
  const row = (label: string, value: string) =>
    `<tr><td style="padding:8px 0;border-top:1px solid #dddddd;color:#55555a">${label}</td><td style="padding:8px 0;border-top:1px solid #dddddd;text-align:right;font-weight:600">${value}</td></tr>`;
  const lost = worst.share >= 0.005;
  return letter(
    `ефективност ${percent(s.oee ?? 0)} за ${period}`,
    `<h1 style="margin:8px 0 4px;font-size:26px;line-height:1.25">${lost ? `Най-много губите от: ${name.toLowerCase()}` : "Линията работи почти без загуби"}</h1>
<p style="margin:0 0 20px">${lost ? `${percent(worst.share)} от планираното време. ${text}` : "Няма голяма загуба за изтеклата седмица."}</p>
<table style="width:100%;border-collapse:collapse">
${row("Ефективност", percent(s.oee ?? 0) + change)}
${row("Добра продукция", `${number(s.good)} бр.`)}
${row("Непланиран престой", `${number(shifts.reduce((sum, r) => sum + r.unplannedStopSeconds, 0) / 60)} мин.`)}
${s.topCause ? row("Главна причина", `${escape(s.topCause.name)}, ${number(s.topCause.minutes)} мин.`) : ""}
${row("Въведени смени", String(shifts.length))}
${missing.length ? row("Невъведени смени", missing.map((m) => [short(m.date), nameOf({ name: "", ...m })].filter(Boolean).join(" ")).join(", ")) : ""}
</table>${link("overview", "Виж подробно")}`,
  );
}
