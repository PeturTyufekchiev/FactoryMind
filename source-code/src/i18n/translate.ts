import { deviceStore } from "../lib/consent";
import en from "./en.json";
const dictionary: Record<string, string> = en;
const prefixes: Record<string, string> = {
  "Измерена стойност ": "Measured value ",
  "Реално използвани ": "Actually used ",
  "Дължина на лента ": "Conveyor length ",
  "Скорост на лента ": "Conveyor speed ",
  "Режим на лента ": "Conveyor mode ",
  "Сценарий · дължина на лента ": "Scenario · conveyor length ",
  "Сценарий · скорост на лента ": "Scenario · conveyor speed ",
  "Паспорт · ": "Passport · ",
  "QR паспорт ": "QR passport ",
  "Търсене в документация ": "Search documentation ",
  "Ръководство за ": "Manual for ",
  "Финансови параметри · ": "Financial parameters · ",
  "Ремонт или подмяна · ": "Repair or replace · ",
  "МАШИНА ": "MACHINE ",
  "Сервизни известия, ": "Maintenance notifications, ",
  "Класация · ": "Ranking · ",
  "Производител на машина ": "Manufacturer of machine ",
  "Модел на машина ": "Model of machine ",
  "Вариант на машина ": "Equipment mode for machine ",
  "Капацитет на станция ": "Station capacity ",
  "Тип на станция ": "Station type ",
  "Буфер след машина ": "Buffer after machine ",
  "По-рано: ": "Move earlier: ",
  "По-късно: ": "Move later: ",
  "Премахни: ": "Remove: ",
  "Име на станция ": "Station name ",
  "Каталог за машина ": "Catalog for machine ",
  "Изтрий ": "Delete ",
  "Изтегли ": "Download ",
};
function exact(value: string) {
  const leading = value.match(/^\s*/)?.[0] ?? "",
    trailing = value.match(/\s*$/)?.[0] ?? "",
    text = value.trim();
  return dictionary[text] === undefined
    ? value
    : leading + dictionary[text] + trailing;
}
/** UI translation never edits stored values or manufacturer documents. */
export function translate(value: string) {
  const mapped = exact(value);
  if (mapped !== value) return mapped;
  for (const [prefix, replacement] of Object.entries(prefixes))
    if (value.startsWith(prefix))
      return replacement + value.slice(prefix.length);
  const deletion = /^Да изтрия окончателно „(.*)“\?$/.exec(value);
  if (deletion) return `Permanently delete “${deletion[1]}”?`;
  return value
    .split(/(\d+(?:[.,]\d+)?|\s*·\s*|:\s*|\s+→\s+)/)
    .map(exact)
    .join("");
}
export function uiText(value: string) {
  return typeof localStorage !== "undefined" &&
    deviceStore.getItem("factorymind.language") === "en"
    ? translate(value)
    : value;
}
export function confirmTranslated(value: string) {
  return window.confirm(uiText(value));
}
export function uiLocale() {
  return typeof localStorage !== "undefined" &&
    deviceStore.getItem("factorymind.language") === "en"
    ? "en-GB"
    : "bg-BG";
}
