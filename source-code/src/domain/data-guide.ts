import { csvHeaders } from "./onboarding";

/** One column of a CSV file, as the data guide explains it. */
export interface GuideColumn {
  name: string;
  meaning: string;
  example: string;
}

/**
 * Column explanations for the two CSV files. Names and example values match
 * what the importer in data.ts accepts; the examples come from the first rows
 * of the Heavy Clay measurements shipped with the app.
 */
export const guideColumns: Record<"oee" | "downtime", GuideColumn[]> = {
  oee: [
    { name: "shiftDate", meaning: "Дата на смяната във формат М/Д/ГГ.", example: "9/22/25" },
    { name: "OEE", meaning: "Обща ефективност като дял от 0 до 1 (или с %). Трябва да е A × P × Q.", example: "0.8254" },
    { name: "Availability", meaning: "Наличност (A): дял на времето, в което линията работи.", example: "0.8902" },
    { name: "Performance", meaning: "Производителност (P): реална спрямо номинална скорост.", example: "0.9272" },
    { name: "Quality", meaning: "Качество (Q): годни спрямо всички изделия.", example: "0.9996" },
    { name: "Sumof goodProductionTimeSec", meaning: "Секунди работа с нормална скорост.", example: "14604" },
    { name: "Sum of slowProductionTimeSec", meaning: "Секунди работа с намалена скорост.", example: "1317" },
    { name: "Sumof plannedTime", meaning: "Планирано производствено време в секунди.", example: "17884" },
    { name: "Sumof idealProductionQuantity", meaning: "Количество при идеална скорост за същото време.", example: "38626.75" },
    { name: "Sum of plannedStopsTimeSec", meaning: "Планирани спирания в секунди.", example: "13111" },
    { name: "Sum of unplannedStopsTimeSec", meaning: "Непланирани спирания в секунди.", example: "668" },
    { name: "Sum of goodQty", meaning: "Годни бройки, цяло число.", example: "35800" },
    { name: "Sum of totalQty", meaning: "Всички произведени бройки, цяло число, не по-малко от годните.", example: "35815" },
  ],
  downtime: [
    { name: "Date", meaning: "Дата на престоя във формат М/Д/ГГ.", example: "9/22/25" },
    { name: "Productcode", meaning: "Код на продукта, който се произвежда. Задължително.", example: "KK200-1" },
    { name: "StopGroup", meaning: "Група на причината. Задължително.", example: "OPERATIONAL" },
    { name: "Stop", meaning: "Конкретна причина за спирането. Задължително.", example: "NO PRODUCTION SCHEDULE" },
    { name: "StopType", meaning: "Точно една от трите стойности: Unplanned, Planned - Included in OEE, Planned - Not included in OEE.", example: "Planned - Not included in OEE" },
    { name: "StopLocation", meaning: "Машината, която е спряла. От тази колона приложението разпознава машините на линията (между 2 и 20 различни).", example: "EXTRUDER PRESS" },
    { name: "ExtraText", meaning: "Бележка на оператора. Ако няма, напишете „-“.", example: "-" },
    { name: "StopStartTime", meaning: "Начало във формат ГГГГ-ММ-ДД ЧЧ:ММ, местно време.", example: "2025-09-22 07:15" },
    { name: "StopEndTime", meaning: "Край в същия формат. Не може да е преди началото.", example: "2025-09-22 10:31" },
    { name: "StopDuration(min)", meaning: "Продължителност в минути. Трябва да съвпада с началото и края (±1 минута).", example: "196.9" },
  ],
};

function csvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** A ready-to-fill template: the exact header plus one example row. */
export function csvTemplate(kind: "oee" | "downtime") {
  const byName = new Map(guideColumns[kind].map((c) => [c.name, c.example]));
  const header = csvHeaders[kind];
  return (
    header.join(",") +
    "\r\n" +
    header.map((name) => csvCell(byName.get(name) ?? "")).join(",") +
    "\r\n"
  );
}
