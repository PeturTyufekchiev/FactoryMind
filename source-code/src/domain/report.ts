import type { FactoryProfile } from "./factories";
import type { Shift, Downtime } from "./data";
import { metrics, diagnostics } from "./analytics";
export const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function factoryReport(
  factory: FactoryProfile,
  shifts: Shift[],
  stops: Downtime[],
  selection: { period: string; from: string; to: string },
  english = false,
) {
  const m = metrics(shifts),
    d = diagnostics(stops),
    e = escapeHtml,
    locale = english ? "en-GB" : "bg-BG",
    figure = (n: number, digits = 2) =>
      n.toLocaleString(locale, { maximumFractionDigits: digits });
  const labels = english
    ? [
        "Factory report",
        "Product",
        "Source",
        "Period",
        "Good units",
        "Total units",
        "Mean recorded OEE",
        "Good units / planned hour",
        "Unplanned downtime (min)",
        "Machine",
        "Manufacturer / model",
        "Assumed capacity / min",
        "Assumptions",
        "Recorded historical metrics and model assumptions are separate. No prediction accuracy is claimed.",
        "Print / save as PDF",
      ]
    : [
        "Отчет за фабриката",
        "Продукт",
        "Източник",
        "Период",
        "Годни изделия",
        "Общо изделия",
        "Средна ефективност (OEE)",
        "Годни / планиран час",
        "Непланиран престой (мин.)",
        "Машина",
        "Производител / модел",
        "Допуснат капацитет / мин.",
        "Допускания",
        "Историческите показатели и моделните допускания са отделни. Не се заявява прогнозна точност.",
        "Печат / запази като PDF",
      ];
  const value = (n: number | null) => (n === null ? "—" : figure(n));
  return `<!doctype html><html lang="${english ? "en" : "bg"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>FactoryMind — ${e(factory.name)}</title><style>body{font:15px/1.7 system-ui,sans-serif;max-width:1000px;margin:40px auto;padding:0 24px;color:#172538}h1{font-size:36px;color:#12465b}h2{margin-top:35px}small{color:#53667a}table{border-collapse:collapse;width:100%;margin:25px 0}th,td{text-align:left;padding:12px;border-bottom:1px solid #cdd8df}th{background:#edf5f7}article{border-left:4px solid #167d97;padding:12px 20px;background:#f2f7fa}button{padding:12px 20px;background:#12465b;color:white;border:0;border-radius:6px;cursor:pointer}@media print{button{display:none}body{margin:0;max-width:none}tr,article{break-inside:avoid}}</style><button onclick="window.print()">${labels[14]}</button><h1>FactoryMind · ${labels[0]}</h1><h2>${e(factory.name)}</h2><p>${labels[1]}: ${e(factory.product)}<br>${labels[2]}: ${e(factory.source.label)} · ${e(factory.source.attribution)}<br>${labels[3]}: ${e(selection.period)} · ${e(selection.from || "—")} – ${e(selection.to || "—")}</p><small>${e(new Date().toLocaleString(locale, { dateStyle: "long", timeStyle: "short" }))}</small><table>${[
    [labels[4], figure(m.good)],
    [labels[5], figure(m.total)],
    [labels[6], m.meanOee === null ? "—" : value(m.meanOee * 100) + "%"],
    [labels[7], value(m.goodPerHour)],
    [labels[8], value(d.unplanned)],
  ]
    .map(([key, v]) => `<tr><th>${e(key)}</th><td>${e(v)}</td></tr>`)
    .join(
      "",
    )}</table><h2>${labels[9]}</h2><table><thead><tr><th>${labels[9]}</th><th>${labels[10]}</th><th>${labels[11]}</th></tr></thead><tbody>${factory.baseline.machines.map((machine) => `<tr><td>${e(machine.name)}</td><td>${e([machine.manufacturer, machine.model].filter(Boolean).join(" ") || (english ? "Generic" : "Без посочен модел"))}</td><td>${e(figure(machine.rate))}</td></tr>`).join("")}</tbody></table><h2>${labels[12]}</h2><article>${e(factory.assumptions)}</article><p>${labels[13]}</p><small>FactoryMind · Simulate. Analyze. Optimize.</small></html>`;
}
