import { csvHeaders } from "./onboarding";
import Papa from "papaparse";
import { downtimeAliases, oeeAliases, parseDowntime, parseOee } from "./data";
import type { StopType } from "./data";

/**
 * Shifts and stops typed into the app instead of uploaded. They are turned
 * into the same two CSV files the importer reads, so every page and the
 * calculations work exactly as they do for an uploaded file.
 */
export interface ManualShift {
  id: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  plannedMinutes: number | null;
  /** Nominal speed of the line, pieces per minute. */
  speed: number | null;
  total: number | null;
  /** Good pieces; empty means all produced pieces were good. */
  good: number | null;
  unplannedStopMinutes: number | null;
  plannedStopMinutes: number | null;
  slowMinutes: number | null;
}

export interface ManualStop {
  id: string;
  machine: string;
  /** ISO date of the start, YYYY-MM-DD. */
  date: string;
  /** HH:MM; an end before the start means the stop ran past midnight. */
  startTime: string;
  endTime: string;
  type: StopType;
  group: string;
  cause: string;
  product: string;
  note: string;
}

export const stopTypes: [StopType, string][] = [
  ["Unplanned", "Непланиран (повреда, авария)"],
  ["Planned - Included in OEE", "Планиран, влиза в OEE (смяна на артикул)"],
  ["Planned - Not included in OEE", "Планиран, не влиза в OEE (почивка, без план)"],
];

/** Stored codes match the groups the shipped data uses; labels are shown. */
export const stopGroups: [string, string][] = [
  ["FAILURE", "Повреда"],
  ["CHANGEOVER", "Смяна на артикул / калъп"],
  ["MATERIAL", "Материал / захранване"],
  ["QUALITY", "Качество"],
  ["CLEANING", "Почистване / поддръжка"],
  ["OPERATIONAL", "Организация / друго"],
];

export type FieldErrors = Record<string, string>;

export interface ShiftResult {
  errors: FieldErrors;
  warnings: FieldErrors;
  /** Present only when the shift has no errors. */
  values?: {
    plannedSeconds: number;
    goodSeconds: number;
    slowSeconds: number;
    idealQuantity: number;
    plannedStopSeconds: number;
    unplannedStopSeconds: number;
    good: number;
    total: number;
    availability: number;
    performance: number;
    quality: number;
    oee: number;
  };
}

const isInt = (v: number | null): v is number =>
  v !== null && Number.isInteger(v);
const isNum = (v: number | null): v is number =>
  v !== null && Number.isFinite(v);

export function validDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return (
    d.getUTCFullYear() === +m[1] &&
    d.getUTCMonth() === +m[2] - 1 &&
    d.getUTCDate() === +m[3] &&
    +m[1] >= 2000 &&
    +m[1] <= 2100
  );
}

/** Checks one shift and works out the values the importer expects. */
export function evaluateShift(s: ManualShift): ShiftResult {
  const errors: FieldErrors = {},
    warnings: FieldErrors = {};
  if (!validDate(s.date)) errors.date = "Изберете дата.";
  if (!isNum(s.plannedMinutes) || s.plannedMinutes <= 0 || s.plannedMinutes > 1440)
    errors.plannedMinutes = "Въведете минути от 1 до 1440.";
  if (!isNum(s.speed) || s.speed <= 0 || s.speed > 100000)
    errors.speed = "Въведете скорост над 0 бр./мин.";
  if (!isInt(s.total) || s.total < 0)
    errors.total = "Въведете цяло число бройки, 0 или повече.";
  if (s.good !== null && (!isInt(s.good) || s.good < 0))
    errors.good = "Въведете цяло число бройки, 0 или повече.";
  else if (s.good !== null && isInt(s.total) && s.good > s.total)
    errors.good = "Годните не може да са повече от произведените.";
  for (const key of [
    "unplannedStopMinutes",
    "plannedStopMinutes",
    "slowMinutes",
  ] as const) {
    const v = s[key];
    if (v !== null && (!isNum(v) || v < 0))
      errors[key] = "Въведете минути, 0 или повече.";
  }
  const planned = s.plannedMinutes ?? 0,
    plannedStop = s.plannedStopMinutes ?? 0,
    unplanned = s.unplannedStopMinutes ?? 0,
    slow = s.slowMinutes ?? 0;
  if (!errors.plannedMinutes && !errors.plannedStopMinutes && plannedStop >= planned)
    errors.plannedStopMinutes = "Планираният престой трябва да е по-кратък от смяната.";
  const scheduled = planned - plannedStop;
  if (
    !errors.plannedMinutes &&
    !errors.plannedStopMinutes &&
    !errors.unplannedStopMinutes &&
    unplanned > scheduled
  )
    errors.unplannedStopMinutes = `Престоят не може да е над ${round(scheduled)} мин. работно време.`;
  const running = scheduled - unplanned;
  if (!errors.slowMinutes && !errors.unplannedStopMinutes && slow > running)
    errors.slowMinutes = `Бавната работа не може да е над ${round(running)} мин.`;
  if (Object.keys(errors).length) return { errors, warnings };
  const total = s.total!,
    good = s.good ?? total,
    ideal = s.speed! * running;
  if (total === 0) warnings.total = "0 бройки за цяла смяна. Проверете дали линията е работила.";
  else if (total > ideal * 1.001)
    warnings.total = `Повече от възможното при тази скорост (${Math.round(ideal).toLocaleString("bg-BG")} бр.). Проверете скоростта или времето.`;
  if (running === 0 && total > 0)
    warnings.unplannedStopMinutes = "Цялата смяна е престой, а има произведени бройки.";
  const availability = scheduled > 0 ? running / scheduled : 0,
    performance = ideal > 0 ? total / ideal : 0,
    quality = total > 0 ? good / total : 0;
  return {
    errors,
    warnings,
    values: {
      plannedSeconds: Math.round(scheduled * 60),
      goodSeconds: Math.round((running - slow) * 60),
      slowSeconds: Math.round(slow * 60),
      idealQuantity: round(ideal),
      plannedStopSeconds: Math.round(plannedStop * 60),
      unplannedStopSeconds: Math.round(unplanned * 60),
      good,
      total,
      availability,
      performance,
      quality,
      oee: availability * performance * quality,
    },
  };
}

export interface StopResult {
  errors: FieldErrors;
  minutes?: number;
  start?: string;
  end?: string;
}

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Checks one stop; an end time before the start runs into the next day. */
export function evaluateStop(s: ManualStop): StopResult {
  const errors: FieldErrors = {};
  if (!s.machine.trim()) errors.machine = "Посочете машината.";
  if (!validDate(s.date)) errors.date = "Изберете дата.";
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!time.test(s.startTime)) errors.startTime = "Въведете час, например 10:30.";
  if (!time.test(s.endTime)) errors.endTime = "Въведете час, например 10:42.";
  if (!stopTypes.some(([t]) => t === s.type)) errors.type = "Изберете тип.";
  if (!stopGroups.some(([g]) => g === s.group)) errors.group = "Изберете група.";
  if (!s.cause.trim()) errors.cause = "Опишете причината накратко.";
  if (!s.product.trim()) errors.product = "Посочете продукта.";
  if (Object.keys(errors).length) return { errors };
  const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  let minutes = toMin(s.endTime) - toMin(s.startTime);
  const endDate = minutes < 0 ? addDays(s.date, 1) : s.date;
  if (minutes < 0) minutes += 1440;
  if (minutes === 0) errors.endTime = "Краят трябва да е след началото.";
  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    minutes,
    start: `${s.date} ${s.startTime}`,
    end: `${endDate} ${s.endTime}`,
  };
}

function round(v: number) {
  return Math.round(v * 1000) / 1000;
}
function usDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${+m}/${+d}/${y}`;
}
function cell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}
const fixed = (v: number) => v.toFixed(6);

const shiftLabels: Record<string, string> = {
  date: "Дата",
  plannedMinutes: "Планирано време",
  speed: "Номинална скорост",
  total: "Произведени общо",
  good: "Годни",
  unplannedStopMinutes: "Непланиран престой",
  plannedStopMinutes: "Планиран престой",
  slowMinutes: "Бавна работа",
};
const stopLabels: Record<string, string> = {
  machine: "Машина",
  date: "Дата",
  startTime: "Начало",
  endTime: "Край",
  type: "Тип",
  group: "Група",
  cause: "Причина",
  product: "Продукт",
};
const firstError = (errors: FieldErrors, labels: Record<string, string>) => {
  const [key, message] = Object.entries(errors)[0];
  return `${labels[key] ?? key}: ${message}`;
};

/** The shift file, in the importer's own column names. */
export function shiftsCsv(shifts: ManualShift[]) {
  if (!shifts.length) throw Error("Добавете поне една смяна.");
  const dates = new Set<string>();
  const rows = shifts.map((s, i) => {
    const r = evaluateShift(s);
    const v = r.values;
    if (!v)
      throw Error(`Смяна ${i + 1} · ${firstError(r.errors, shiftLabels)}`);
    if (dates.has(s.date))
      throw Error(`Смяна ${i + 1}: датата ${s.date} вече е въведена в друга смяна.`);
    dates.add(s.date);
    return [
      usDate(s.date),
      fixed(v.oee),
      fixed(v.availability),
      fixed(v.performance),
      fixed(v.quality),
      String(v.goodSeconds),
      String(v.slowSeconds),
      String(v.plannedSeconds),
      String(v.idealQuantity),
      String(v.plannedStopSeconds),
      String(v.unplannedStopSeconds),
      String(v.good),
      String(v.total),
    ];
  });
  return [csvHeaders.oee, ...rows].map((r) => r.join(",")).join("\r\n") + "\r\n";
}

/** The stops file, in the importer's own column names. */
export function stopsCsv(stops: ManualStop[]) {
  const rows = stops.map((s, i) => {
    const r = evaluateStop(s);
    if (r.minutes === undefined)
      throw Error(`Престой ${i + 1} · ${firstError(r.errors, stopLabels)}`);
    return [
      usDate(s.date),
      s.product.trim(),
      s.group,
      s.cause.trim(),
      s.type,
      s.machine.trim(),
      s.note.trim() || "-",
      r.start!,
      r.end!,
      String(r.minutes),
    ].map(cell);
  });
  return [csvHeaders.downtime, ...rows].map((r) => r.join(",")).join("\r\n") + "\r\n";
}

let counter = 0;
const uid = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`;

export function emptyShift(previous?: ManualShift): ManualShift {
  const date = previous?.date && validDate(previous.date)
    ? addDays(previous.date, 1)
    : new Date().toISOString().slice(0, 10);
  return {
    id: uid(),
    date,
    plannedMinutes: previous?.plannedMinutes ?? 480,
    speed: previous?.speed ?? null,
    total: null,
    good: null,
    unplannedStopMinutes: null,
    plannedStopMinutes: null,
    slowMinutes: null,
  };
}

export function emptyStop(product: string, previous?: ManualStop): ManualStop {
  return {
    id: uid(),
    machine: previous?.machine ?? "",
    date: previous?.date ?? new Date().toISOString().slice(0, 10),
    startTime: "",
    endTime: "",
    type: "Unplanned",
    group: "FAILURE",
    cause: "",
    product: previous?.product ?? product,
    note: "",
  };
}

/** Total stop minutes per day, to compare with the shift totals. */
export function stopMinutesByDate(stops: ManualStop[]) {
  const byDate = new Map<string, number>();
  for (const s of stops) {
    const m = evaluateStop(s).minutes;
    if (m !== undefined && s.type === "Unplanned")
      byDate.set(s.date, (byDate.get(s.date) ?? 0) + m);
  }
  return byDate;
}

/**
 * Adds typed rows to a factory's existing file, in that file's own column
 * order, so earlier rows stay exactly as they were. A shift on a date the file
 * already has is refused rather than counted twice.
 */
export function appendRows(
  existing: string | undefined,
  kind: "oee" | "downtime",
  added: string,
): string {
  if (!existing?.trim()) return added;
  const aliases: Record<string, string[]> =
    kind === "oee" ? oeeAliases : downtimeAliases;
  const keyOf = (name: string) =>
    Object.entries(aliases).find(([, names]) => names.includes(name.trim()))?.[0];
  const read = (text: string) =>
    Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: true })
      .data;
  const old = read(existing),
    header = old[0].map((h) => h.trim()),
    fresh = read(added),
    freshHeader = fresh[0];
  if (kind === "oee") {
    const known = new Set(parseOee(existing).data.map((r) => r.date));
    for (const r of parseOee(added).data)
      if (known.has(r.date))
        throw Error(
          `Смяна за ${r.date} вече има в данните на фабриката. Изберете друга дата.`,
        );
  } else parseDowntime(existing);
  const factoryColumn = header.indexOf("FactoryId");
  const factoryId = factoryColumn >= 0 ? (old[1]?.[factoryColumn] ?? "") : "";
  const rows = fresh.slice(1).map((row) =>
    header.map((h) => {
      if (h === "FactoryId") return factoryId;
      const key = keyOf(h);
      const index = key ? freshHeader.findIndex((f) => keyOf(f) === key) : -1;
      return cell(index >= 0 ? row[index] : "");
    }),
  );
  const ending = /\r?\n$/.test(existing) ? "" : "\r\n";
  return existing + ending + rows.map((r) => r.join(",")).join("\r\n") + "\r\n";
}
