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
  "Премахни ": "Remove ",
  "Име на станция ": "Station name ",
  "Каталог за машина ": "Catalog for machine ",
  "Изтрий ": "Delete ",
  "Изтегли ": "Download ",
};
/** Sentences with a name inside; the words around it change places in English. */
const patterns: [RegExp, string][] = [
  [/^Да изтрия окончателно „(.*)“\?$/, "Permanently delete “$1”?"],
  [/^Нещо се обърка\. Опитайте отново\. \((.+)\)$/, "Something went wrong. Try again. ($1)"],
  [/^Вече нямате достъп до „(.+)“\. Обърнете се към администратора\.$/, "You no longer have access to “$1”. Contact the administrator."],
  [/^Премести (.+) чрез плъзгане$/, "Move $1 by dragging"],
  [/^Премести (.+) по-рано$/, "Move $1 earlier"],
  [/^Премести (.+) по-късно$/, "Move $1 later"],
  [/^(.+): производствена линия с (\d+) етапа\. Изберете машина за подробности\.$/, "$1: production line with $2 stages. Choose a machine for details."],
  [/^Конфигурацията „(.+)“ е заредена локално\.$/, "The configuration “$1” is loaded locally."],
  [/^(.+) минути в (.+) събития — (.+) от избраната категория\.$/, "$1 minutes in $2 events — $3 of the selected category."],
  [/^(.+) мин\. работа$/, "$1 min running"],
  [/^от (.+) мин\. планирано време$/, "out of $1 min planned"],
  [/^от (.+) бр\. възможни$/, "out of $1 pcs possible"],
  [/^от (.+) възможни$/, "out of $1 possible"],
  [/^от (.+) бр\. произведени$/, "out of $1 pcs produced"],
  [/^(.+) бр\. произведени$/, "$1 pcs produced"],
  [/^(.+) бр\. добри$/, "$1 good pcs"],
  [/^средното на (\d+) смени, от (.+) до (.+)$/, "the average of $1 shifts, from $2 to $3"],
  [/^(.+) добри за (.+) планирани часа$/, "$1 good pcs in $2 planned hours"],
  [/^: смени (\d+), престои (\d+)$/, ": $1 shifts, $2 stops"],
  [/^(\d+) аварии чакат ремонт$/, "$1 breakdowns are waiting for repair"],
  [/^(\d+) задачи са просрочени$/, "$1 tasks are overdue"],
  [/^(\d+) машини са за проверка$/, "$1 machines need a check"],
  [/^(\d+) части са за поръчка$/, "$1 parts need ordering"],
  [/^(.+) промени$/, "$1 changed"],
  [/^Класация · (\d+) допустими от (\d+)$/, "Ranking · $1 feasible of $2"],
  [/^Изтриване на (.+)$/, "Delete $1"],
  [/^Изтрий незавършената смяна (.+)$/, "Delete the unfinished shift $1"],
  [/^За (.+) вече има смени\. Да добавя новите като допълнителни смени за тези дни\?$/, "There are already shifts for $1. Add the new ones as extra shifts for those days?"],
  [/^Смени: (.+) и още (\d+)$/, "Shifts: $1 and $2 more"],
  [/^(.+) и още (\d+)$/, "$1 and $2 more"],
  [/^Има конфликт с (.+)\. Да запазя преместването\?$/, "It conflicts with $1. Save the move?"],
  [/^Преки разходи (.+)$/, "Direct costs $1"],
  [/^наблюдавана медиана (.+) ч\. от (.+) приключени ремонта със същия код\. Това не е обещан срок\.$/, "observed median of $1 h from $2 finished repairs with the same code. This is not a promised time."],
  [/^Сервизни известия, (\d+) непрочетени$/, "Maintenance notifications, $1 unread"],
  [/^Статус на заявка (.+)$/, "Status of request $1"],
  [/^Задача #(\d+) · (.+)$/, "Work order #$1 · $2"],
  [/^Стъпка (\d+) от (\d+)$/, "Step $1 of $2"],
  [/^(\d+) от (\d+)$/, "$1 of $2"],
  [/^напр\. (.+)$/, "e.g. $1"],
  [/^Здравейте, (.+)$/, "Hello, $1"],
  [/^Поне (\d+) знака\.$/, "At least $1 characters."],
  [/^Най-малко (.+)\.$/, "At least $1."],
  [/^Най-много (.+)\.$/, "At most $1."],
  [/^След (.+) мес\.$/, "After $1 mo."],
  [/^при период от (.+) мес\.$/, "over a period of $1 mo."],
  [/^разлика в днешни пари за (.+) г\.$/, "difference in today's money over $1 y."],
  [/^Една позиция прави (.+) от времето\.$/, "One item makes up $1 of the time."],
  [/^(\d+) позиции правят (.+) от времето\.$/, "$1 items make up $2 of the time."],
  [/^(.+): въведеният праг е достигнат \((.+); източник: (.+)\)$/, "$1: the entered limit has been reached ($2; source: $3)"],
  [/^Колона (.+) съдържа данни, но няма име\.$/, "Column $1 holds data but has no name."],
  [/^Липсва файл: (.+)\.$/, "Missing file: $1."],
  [/^Липсва или е невалидно поле: (.+)\.$/, "A field is missing or invalid: $1."],
  [/^Липсва (.+)\.$/, "$1 is missing."],
  [/^Машина (\d+) няма име или то е над 60 знака\.$/, "Machine $1 has no name, or it is over 60 characters."],
  [/^Въведете точния модел на „(.+)“ или изберете базова машина\.$/, "Enter the exact model of “$1” or choose a base machine."],
  [/^Невалидна лента след „(.+)“\. Дължината е 0–1000 м, скоростта 1–600 м\/мин\.$/, "Invalid belt after “$1”. The length is 0–1000 m, the speed 1–600 m/min."],
  [/^Свободна клетка: колона (\d+), ред (\d+)$/, "Free cell: column $1, row $2"],
  [/^(.+) отхвърлени записа; първа грешка: (.+)\.$/, "$1 rejected records; first error: $2."],
  [/^Престоят не може да е над (.+) мин\. работно време\.$/, "The stop cannot be over $1 min of working time."],
  [/^Бавната работа не може да е над (.+) мин\.$/, "Slow running cannot be over $1 min."],
  [/^Повече от възможното при тази скорост \((.+) бр\.\)\. Проверете скоростта или времето\.$/, "More than this speed allows ($1 units). Check the speed or the time."],
  [/^Смяна (\d+): за (.+) има няколко смени\. Изберете A, B или C за всяка от тях\.$/, "Shift $1: there are several shifts for $2. Choose A, B or C for each of them."],
  [/^Смяна (\d+): (.+), смяна ([ABC]) вече е въведена като смяна (\d+)\.$/, "Shift $1: $2, shift $3 is already entered as shift $4."],
  [/^Смяна (\d+): (.+) вече е въведена като смяна (\d+)\.$/, "Shift $1: $2 is already entered as shift $3."],
  [/^Ред (\d+): „(.*)“ не е дата\. Пример: 10\.12\.2026\.$/, "Row $1: “$2” is not a date. Example: 10.12.2026."],
  [/^Ред (\d+): „(.*)“ не е число\.$/, "Row $1: “$2” is not a number."],
  [/^Минимум (\d+) символа$/, "At least $1 characters"],
  [/^Невалидни параметри за (.+)\. Междинният буфер е поне 1; честота 0 изключва случайните откази\.$/, "Invalid parameters for $1. A buffer between stations is at least 1; a frequency of 0 turns random failures off."],
  [/^(.+): капацитет \+(.+)%$/, "$1: capacity +$2%"],
  [/^(.+): ремонт −(.+)%$/, "$1: repair −$2%"],
  [/^Капацитет \+(.+)% само за (.+)\.$/, "Capacity +$1% only for $2."],
  [/^Време за ремонт −(.+)% само за (.+)\.$/, "Repair time −$1% only for $2."],
];
function exact(value: string) {
  const leading = value.match(/^\s*/)?.[0] ?? "",
    trailing = value.match(/\s*$/)?.[0] ?? "",
    text = value.trim();
  return dictionary[text] === undefined
    ? value
    : leading + dictionary[text] + trailing;
}
/** UI translation never edits stored values or manufacturer documents. */
export function translate(value: string): string {
  const mapped = exact(value);
  if (mapped !== value) return mapped;
  for (const [sentence, english] of patterns) {
    const found = sentence.exec(value);
    if (found)
      return english.replace(/\$(\d)/g, (_, n: string) => exact(found[+n]));
  }
  for (const [prefix, replacement] of Object.entries(prefixes))
    if (value.startsWith(prefix))
      return replacement + value.slice(prefix.length);
  // Each side of a "·", ": " or arrow may be a whole sentence of its own.
  const parts = value.split(/(\s*·\s*|:\s+|\s+→\s+|\n)/);
  if (parts.length > 1)
    return parts.map((p, i) => (i % 2 ? p : translate(p))).join("");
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
