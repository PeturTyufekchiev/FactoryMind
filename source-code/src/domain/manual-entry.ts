import { csvHeaders } from "./onboarding";
import Papa from "papaparse";
import {
  downtimeAliases,
  oeeAliases,
  parseDowntime,
  parseOee,
  shiftLetter,
  wholeShift,
} from "./data";
import type { Shift, StopType } from "./data";
import type { BusinessFiles } from "./onboarding";

/**
 * Shifts and stops typed into the app instead of uploaded. They are turned
 * into the same two CSV files the importer reads, so every page and the
 * calculations work exactly as they do for an uploaded file.
 */
export interface ManualShift {
  id: string;
  /** "" for one shift a day, otherwise A, B or C. */
  shift: ShiftName;
  /** Free name, e.g. "Нощна, екип Иванов". Kept in the ShiftName column. */
  name: string;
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

export type ShiftName = "" | "A" | "B" | "C";
export const shiftNames: [ShiftName, string][] = [
  ["", "Една смяна на ден"],
  ["A", "Смяна A"],
  ["B", "Смяна B"],
  ["C", "Смяна C"],
];
const shiftKey = (s: ManualShift) => `${s.date}|${s.shift}`;
/** The name kept with the shift: the typed name, else its letter. */
export const nameOf = (s: Pick<ManualShift, "name" | "shift">) =>
  s.name.trim() || (s.shift ? `Смяна ${s.shift}` : "");
const entryKey = (s: ManualShift) => JSON.stringify({ ...s, id: "" });

/** The list with exact repeats left out; the first copy stays. */
export function withoutRepeats(shifts: ManualShift[]) {
  const seen = new Set<string>();
  return shifts.filter((s) => {
    const key = entryKey(s);
    return !seen.has(key) && !!seen.add(key);
  });
}

/**
 * True while a card holds no figures of its own. The date, planned time and
 * speed do not count: they are carried over from the previous shift.
 */
export const isBlankShift = (s: ManualShift) =>
  !s.name.trim() &&
  s.total === null &&
  s.good === null &&
  s.unplannedStopMinutes === null &&
  s.plannedStopMinutes === null &&
  s.slowMinutes === null;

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
  ["Planned - Included in OEE", "Планиран, влиза в ефективността (смяна на артикул)"],
  ["Planned - Not included in OEE", "Планиран, не влиза в ефективността (почивка, без план)"],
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

/** One tap in the short shift form; public.add_shift stores the same words. */
export const stopReasons: [string, string][] = [
  ["FAILURE", "Повреда"],
  ["MATERIAL", "Липса на материал"],
  ["CHANGEOVER", "Настройка"],
  ["CLEANING", "Почистване"],
  ["QUALITY", "Проблем с качеството"],
  ["OPERATIONAL", "Друго"],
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
  else if (s.date > today()) errors.date = "Тази дата още не е дошла.";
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
  else if (s.date > today()) errors.date = "Тази дата още не е дошла.";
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
  // A card left blank next to filled ones is not a mistake.
  const anyFilled = shifts.some((s) => !isBlankShift(s));
  const leftBlank = (s: ManualShift) => anyFilled && isBlankShift(s);
  const taken = new Map<string, number>();
  const perDate = new Map<string, ManualShift[]>();
  for (const s of shifts)
    if (!leftBlank(s))
      perDate.set(s.date, [...(perDate.get(s.date) ?? []), s]);
  const rows = shifts.map((s, i) => {
    if (leftBlank(s)) return null;
    const r = evaluateShift(s);
    const v = r.values;
    if (!v)
      throw Error(`Смяна ${i + 1} · ${firstError(r.errors, shiftLabels)}`);
    const same = perDate.get(s.date)!;
    if (same.length > 1 && same.some((x) => x.shift === ""))
      throw Error(
        `Смяна ${i + 1}: за ${s.date} има няколко смени. Изберете A, B или C за всяка от тях.`,
      );
    const earlier = taken.get(shiftKey(s));
    if (earlier !== undefined && entryKey(shifts[earlier]) === entryKey(s))
      return null;
    if (earlier !== undefined)
      throw Error(
        `Смяна ${i + 1}: ${s.date}${s.shift ? `, смяна ${s.shift}` : ""} вече е въведена като смяна ${earlier + 1}.`,
      );
    taken.set(shiftKey(s), i);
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
      cell(nameOf(s)),
    ];
  });
  const header = [...csvHeaders.oee, "ShiftName"];
  return (
    [header, ...rows.filter((r): r is string[] => r !== null)]
      .map((r) => r.join(","))
      .join("\r\n") + "\r\n"
  );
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

/** Today by the local clock; toISOString would say yesterday after midnight. */
export function today(now = new Date()) {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function emptyShift(
  previous?: Pick<ManualShift, "shift" | "date" | "plannedMinutes" | "speed">,
): ManualShift {
  const sameDay = previous?.shift === "A" || previous?.shift === "B";
  const shift: ShiftName =
    previous?.shift === "A" ? "B" : previous?.shift === "B" ? "C" : previous?.shift === "C" ? "A" : "";
  const date =
    previous?.date && validDate(previous.date)
      ? sameDay
        ? previous.date
        : addDays(previous.date, 1)
      : today();
  return {
    id: uid(),
    shift,
    name: "",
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

export function emptyStop(
  product: string,
  previous?: ManualStop,
  date = today(),
): ManualStop {
  return {
    id: uid(),
    machine: previous?.machine ?? "",
    date: previous?.date ?? date,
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
 * order. A row that is already in the file, with the same values, is skipped
 * rather than counted twice. Old rows keep their values; only an empty
 * ShiftName cell is added to them when the file had no such column.
 */
export function mergeRows(
  existing: string | undefined,
  kind: "oee" | "downtime",
  added: string,
): { text: string; added: number; skipped: number } {
  const read = (text: string) =>
    Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: true })
      .data;
  const fresh = read(added),
    freshHeader = fresh[0].map((h) => h.trim());
  if (!existing?.trim())
    return { text: added, added: fresh.length - 1, skipped: 0 };
  const aliases: Record<string, string[]> =
    kind === "oee" ? oeeAliases : downtimeAliases;
  const keyOf = (name: string) =>
    Object.entries(aliases).find(([, names]) => names.includes(name.trim()))?.[0];
  const old = read(existing),
    header = old[0].map((h) => h.trim());
  const fingerprints = (text: string) =>
    kind === "oee"
      ? parseOee(text).data.map((r: Shift) =>
          [r.date, r.totalQuantity, r.goodQuantity, r.plannedSeconds, r.idealQuantity, r.unplannedStopSeconds].join("|"),
        )
      : parseDowntime(text).data.map((r) =>
          [r.date, r.start, r.end, r.location, r.cause, r.type].join("|"),
        );
  /** Two shifts of one day may make equally much: their names tell them apart. */
  const names = (text: string) =>
    kind === "oee"
      ? savedShifts(text).reverse().map((r) => shiftLetter(r.name) || r.name)
      : [];
  const known = new Map<string, Set<string>>();
  const remember = (key: string, name: string) =>
    known.set(key, (known.get(key) ?? new Set()).add(name));
  const existingNames = names(existing);
  fingerprints(existing).forEach((key, i) => remember(key, existingNames[i] ?? ""));
  const freshKeys = fingerprints(added),
    freshNames = names(added);
  const extend =
    freshHeader.includes("ShiftName") && !header.includes("ShiftName");
  const outHeader = extend ? [...header, "ShiftName"] : header;
  const factoryColumn = header.indexOf("FactoryId");
  const factoryId = factoryColumn >= 0 ? (old[1]?.[factoryColumn] ?? "") : "";
  let skipped = 0;
  const rows: string[][] = [];
  fresh.slice(1).forEach((row, i) => {
    const name = freshNames[i] ?? "",
      there = known.get(freshKeys[i]);
    // Without a name on either side, equal numbers mean the same shift.
    if (there && (!name || there.has("") || there.has(name))) {
      skipped++;
      return;
    }
    remember(freshKeys[i], name);
    rows.push(
      outHeader.map((h) => {
        if (h === "FactoryId") return factoryId;
        if (h === "ShiftName")
          return cell(row[freshHeader.indexOf("ShiftName")] ?? "");
        const key = keyOf(h);
        const index = key ? freshHeader.findIndex((f) => keyOf(f) === key) : -1;
        return cell(index >= 0 ? row[index] : "");
      }),
    );
  });
  if (!rows.length) return { text: existing, added: 0, skipped };
  const line = (r: string[]) => r.join(",");
  const base = extend
    ? [outHeader, ...old.slice(1).map((r) => [...r, ""])]
        .map((r) => line(r.map(cell)))
        .join("\r\n") + "\r\n"
    : existing + (/\r?\n$/.test(existing) ? "" : "\r\n");
  return {
    text: base + rows.map(line).join("\r\n") + "\r\n",
    added: rows.length,
    skipped,
  };
}

/** Shorthand for mergeRows when only the text is needed. */
export const appendRows = (
  existing: string | undefined,
  kind: "oee" | "downtime",
  added: string,
) => mergeRows(existing, kind, added).text;

/** The shifts already in a factory's file, newest first, with their names. */
export function savedShifts(text: string | undefined) {
  if (!text?.trim()) return [];
  const rows = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: false,
  }).data;
  const nameColumn = rows[0]?.map((h) => h.trim()).indexOf("ShiftName") ?? -1;
  return parseOee(text)
    .data.map((r) => ({
      ...r,
      date: r.date,
      name: nameColumn >= 0 ? (rows[r.sourceRow - 1]?.[nameColumn] ?? "").trim() : "",
      total: r.totalQuantity,
      good: r.goodQuantity,
      oee: r.oee,
    }))
    .reverse();
}

/** The file without one of its rows; `sourceRow` is the row's number in it. */
export function withoutRow(text: string, sourceRow: number) {
  const rows = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: false,
  }).data;
  rows.splice(sourceRow - 1, 1);
  // One line ending for all: public.add_shift finds a repeated row by it.
  return Papa.unparse(
    rows.map((row) => row.map((value) => value.replace(/\r$/, ""))),
    { newline: "\r\n" },
  );
}

/**
 * The last shift typed into a factory's file, to carry its time and speed over
 * to the next one. Uploaded files are left out: their ideal quantity may be in
 * another unit, and only typed rows have the ShiftName column.
 */
/** The stops file without the reason that came with a removed shift; undefined when nothing is left. */
export function withoutStopOf(
  stops: string | undefined,
  shift: ReturnType<typeof savedShifts>[number],
) {
  if (!stops?.trim()) return stops;
  const rows = parseDowntime(stops).data;
  const its = rows.find(
    (r) =>
      wholeShift(r) &&
      r.date === shift.date &&
      r.note === shift.name &&
      Math.abs(r.minutes * 60 - shift.unplannedStopSeconds) < 1,
  );
  if (!its) return stops;
  return rows.length > 1 ? withoutRow(stops, its.sourceRow) : undefined;
}
export function lastTypedShift(text: string | undefined) {
  if (!text?.split(/\r?\n/, 1)[0].includes("ShiftName")) return undefined;
  const last = savedShifts(text).reduce<
    ReturnType<typeof savedShifts>[number] | undefined
  >((a, b) => {
    // Colleagues enter their shifts in any order: the latest letter is the last.
    const at = (r: typeof b) => `${r.date} ${shiftLetter(r.name)}`;
    return a && at(a) >= at(b) ? a : b;
  }, undefined);
  if (!last) return undefined;
  const running = (last.plannedSeconds - last.unplannedStopSeconds) / 60;
  return {
    date: last.date,
    shift: shiftLetter(last.name),
    plannedMinutes: round((last.plannedSeconds + last.plannedStopSeconds) / 60),
    speed: running > 0 ? round(last.idealQuantity / running) : null,
  };
}

/** The stops recorded on one date, for a saved shift's detail view. */
export function stopsOn(text: string | undefined, date: string) {
  if (!text?.trim()) return [];
  try {
    return parseDowntime(text).data.filter((r) => r.date === date);
  } catch {
    return [];
  }
}

/** How many shifts the factory's file already has on each of these dates. */
export function shiftsAlreadyOn(existing: string | undefined, dates: string[]) {
  const found = new Map<string, number>();
  if (!existing?.trim()) return found;
  for (const r of parseOee(existing).data)
    if (dates.includes(r.date)) found.set(r.date, (found.get(r.date) ?? 0) + 1);
  return found;
}

type PastedColumn =
  | "date" | "shift" | "name" | "plannedMinutes" | "speed" | "total" | "good"
  | "unplannedStopMinutes" | "plannedStopMinutes" | "slowMinutes";
/** The order used when the pasted rows have no header we recognise. */
const pastedOrder: PastedColumn[] = [
  "date", "shift", "plannedMinutes", "speed", "total", "good", "unplannedStopMinutes",
];
/** First match wins, so the narrower names stand before the wider ones. */
const pastedHeaders: [RegExp, PastedColumn][] = [
  [/дата|date/, "date"],
  [/непланиран|авари|unplanned/, "unplannedStopMinutes"],
  [/планиран.*(престой|спиран)|planned.*stop/, "plannedStopMinutes"],
  [/бавн|slow/, "slowMinutes"],
  [/престой|downtime/, "unplannedStopMinutes"],
  [/планиран|planned/, "plannedMinutes"],
  [/скорост|speed/, "speed"],
  [/годни|добри|good/, "good"],
  [/произвед|общо|total/, "total"],
  [/^име|name/, "name"],
  [/смяна|shift/, "shift"],
];
function pastedColumns(cells: string[]): PastedColumn[] | null {
  const columns = cells.map(
    (c) => pastedHeaders.find(([re]) => re.test(c.toLowerCase()))?.[1],
  );
  const known = columns.filter((c) => c !== undefined);
  // A repeated or missing column means the header is not one we can trust.
  return known.includes("date") &&
    known.includes("total") &&
    new Set(known).size === known.length
    ? (columns as PastedColumn[])
    : null;
}

/**
 * Rows copied from Excel or Google Sheets, one shift per line. With a header
 * line the columns may be in any order; without one they are read as
 * Дата · Смяна · Планирано (мин) · Скорост (бр./мин) · Произведени · Годни ·
 * Непланиран престой (мин). Each line is checked on its own, so one bad line
 * does not hide the good ones.
 */
export function parsePastedShifts(text: string): {
  shifts: ManualShift[];
  errors: string[];
} {
  const shifts: ManualShift[] = [],
    errors: string[] = [];
  let columns = pastedOrder,
    first = true;
  const lines = text.replace(/\r/g, "").split("\n");
  lines.forEach((line, i) => {
    if (!line.replace(/;/g, "").trim()) return;
    const cells = (line.includes("\t") ? line.split("\t") : line.split(";")).map(
      (c) => c.trim(),
    );
    const header = first ? pastedColumns(cells) : null;
    // A first row of words alone is a header we do not know.
    const words = first && !cells.some((c) => /\d/.test(c));
    first = false;
    if (header || words) {
      columns = header ?? pastedOrder;
      return;
    }
    const at = (c: PastedColumn) => cells[columns.indexOf(c)] ?? "";
    const date = pastedDate(at("date"));
    if (!date) {
      errors.push(`Ред ${i + 1}: „${at("date")}“ не е дата. Пример: 10.12.2026.`);
      return;
    }
    const label = at("shift").toUpperCase().replace(/^СМЯНА\s*/, "");
    const shift = ({ "": "", A: "A", B: "B", C: "C", "А": "A", "В": "B", "С": "C" } as Record<string, ShiftName>)[label];
    if (shift === undefined) {
      errors.push(`Ред ${i + 1}: смяната трябва да е A, B, C или празна.`);
      return;
    }
    const numbers = {
      plannedMinutes: pastedNumber(at("plannedMinutes")),
      speed: pastedNumber(at("speed")),
      total: pastedNumber(at("total")),
      good: pastedNumber(at("good")),
      unplannedStopMinutes: pastedNumber(at("unplannedStopMinutes")),
      plannedStopMinutes: pastedNumber(at("plannedStopMinutes")),
      slowMinutes: pastedNumber(at("slowMinutes")),
    };
    const bad = Object.entries(numbers).find(([, n]) => Number.isNaN(n));
    if (bad) {
      errors.push(`Ред ${i + 1}: „${at(bad[0] as PastedColumn)}“ не е число.`);
      return;
    }
    shifts.push({
      id: uid(),
      date,
      shift,
      name: at("name").slice(0, 60),
      ...numbers,
    });
  });
  return { shifts, errors };
}

/** Reads 10.12.2026, 10.12.26, 10.12.2026 г. (how Bulgarian Excel shows it) and 2026-12-10. */
function pastedDate(value: string): string | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})\s*(?:г\.?)?$/.exec(value);
  const iso = m
    ? `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
    : value;
  return validDate(iso) ? iso : null;
}

function pastedNumber(value: string): number | null {
  const clean = value.replace(/[\s\u00a0]/g, "").replace(",", ".");
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : Number.NaN;
}

export type Period = "before" | "after";
export const periodLabels: Record<Period, string> = {
  before: "Основен период",
  after: "Период за сравнение",
};
export interface PeriodEntry {
  shifts: ManualShift[];
  stops: ManualStop[];
}
export type ManualPeriods = Record<Period, PeriodEntry>;
/**
 * The card a form opens with. It continues after the last typed shift only when
 * that lands on yesterday or today: a day off must not date today's shift wrong.
 */
export function openingShift(oee: string | undefined, now = today()) {
  const last = lastTypedShift(oee);
  // Days with A and B but never C: after B comes the next day's A.
  const twoShifts =
    last?.shift === "B" &&
    !oee!.includes("Смяна C") &&
    oee!.split("Смяна B").length > 2;
  const next = emptyShift(twoShifts ? { ...last, shift: "C" } : last);
  return next.date === now || next.date === addDays(now, -1)
    ? next
    : { ...next, date: now, shift: next.shift && ("A" as const) };
}

export type WantedShift = Pick<ManualShift, "date" | "shift">;

/**
 * Usual shifts of the last days that nobody entered. The habit comes from the
 * factory's own three weeks: a weekday counts when it was worked one or two
 * weeks earlier (Monday to Friday while there is no such history), a letter
 * when at least half of the worked days have it.
 */
export function missingShifts(
  oee: string | undefined,
  now = new Date(),
  days = 3,
): WantedShift[] {
  if (!oee?.split(/\r?\n/, 1)[0].includes("ShiftName")) return [];
  const last = addDays(today(now), -1),
    since = addDays(last, -20);
  const worked = new Map<string, Set<ShiftName>>();
  let first = last;
  for (const r of savedShifts(oee)) {
    if (r.date < first) first = r.date;
    if (r.date < since || r.date > last) continue;
    worked.set(r.date, (worked.get(r.date) ?? new Set()).add(shiftLetter(r.name)));
  }
  if (worked.size < 2) return [];
  const usual = (["A", "B", "C", ""] as const).filter(
    (l) => [...worked.values()].filter((d) => d.has(l)).length * 2 >= worked.size,
  );
  const missing: WantedShift[] = [];
  for (let back = days - 1; back >= 0; back--) {
    const date = addDays(last, -back),
      there = worked.get(date),
      weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (date < first || there?.has("")) continue;
    const isWorkday =
      there ||
      (addDays(date, -7) < first
        ? weekday > 0 && weekday < 6
        : worked.has(addDays(date, -7)) || worked.has(addDays(date, -14)));
    if (!isWorkday) continue;
    for (const shift of usual)
      // Yesterday's night shift may still be running or just ending.
      if (!there?.has(shift) && !(shift === "C" && !back && now.getHours() < 8))
        missing.push({ date, shift });
  }
  return missing;
}

/** Blank cards; with a factory's files they keep its speed and planned time. */
export const newPeriods = (existing: BusinessFiles = {}): ManualPeriods => ({
  before: { shifts: [openingShift(existing.beforeOee?.text)], stops: [] },
  after: { shifts: [openingShift(existing.afterOee?.text)], stops: [] },
});

/** Blank cards for after a save, continuing from what was just typed. */
export function nextEntry(p: PeriodEntry): PeriodEntry {
  const last = p.shifts.filter((s) => !isBlankShift(s)).at(-1);
  return { shifts: last ? [emptyShift(last)] : p.shifts, stops: [] };
}

/** True while the period has no figures, only values carried over. */
export const isBlankPeriod = (p: PeriodEntry) =>
  !p.stops.length && p.shifts.every(isBlankShift);

/** True while nothing has been typed into the period yet. */
export const isUntouched = (p: PeriodEntry) =>
  isBlankPeriod(p) && p.shifts.every((s) => s.speed === null);

/**
 * The typed periods as the files an upload would give. With `existing`, the
 * typed rows are added to those files instead of replacing them. The main
 * period is required unless rows are being added to an existing factory.
 * Stops alone may be added to a period that already has shifts.
 */
export function periodFiles(
  periods: ManualPeriods,
  existing?: BusinessFiles,
): { files: BusinessFiles; added: number; skipped: number; stops: number } {
  const files: BusinessFiles = existing ? structuredClone(existing) : {};
  let added = 0,
    skipped = 0,
    stops = 0;
  for (const period of ["before", "after"] as const) {
    const p = periods[period];
    if (isBlankPeriod(p) && (existing || period === "after")) continue;
    const oee = `${period}Oee` as const,
      downtime = `${period}Downtime` as const;
    try {
      if (!p.shifts.every(isBlankShift) || !files[oee]?.text.trim()) {
        const merged = mergeRows(files[oee]?.text, "oee", shiftsCsv(p.shifts));
        files[oee] = {
          name: files[oee]?.name ?? `ръчно-въведени-смени-${period}.csv`,
          text: merged.text,
        };
        added += merged.added;
        skipped += merged.skipped;
      }
      if (p.stops.length) {
        const merged = mergeRows(files[downtime]?.text, "downtime", stopsCsv(p.stops));
        files[downtime] = {
          name: files[downtime]?.name ?? `ръчно-въведени-престои-${period}.csv`,
          text: merged.text,
        };
        stops += merged.added;
        skipped += merged.skipped;
      }
    } catch (e) {
      throw Error(`${periodLabels[period]} · ${(e as Error).message}`);
    }
  }
  if (!added && !skipped && !stops)
    throw Error("Въведете поне една смяна: попълнете „Произведени общо“.");
  return { files, added, skipped, stops };
}
