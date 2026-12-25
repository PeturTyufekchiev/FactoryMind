import Papa from "papaparse";

export type Period = "before" | "after";
export type DataKind = "oee" | "downtime";
export interface DataIssue {
  row: number;
  field: string;
  message: string;
  severity: "warning" | "error";
}
export interface QualityReport {
  records: number;
  blankRows: number;
  emptyColumns: number;
  duplicates: number;
  issues: DataIssue[];
  rejected: number;
  sourceKind?: "synthetic" | "unverified";
  factoryIds?: string[];
}
export interface DataProvenance {
  provenance?: "synthetic" | "unverified";
  factoryId?: string;
}
export interface Shift extends DataProvenance {
  date: string;
  /** A, B or C, when the row says which shift of the day it was. */
  shift?: string;
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  goodSeconds: number;
  slowSeconds: number;
  plannedSeconds: number;
  idealQuantity: number;
  plannedStopSeconds: number;
  unplannedStopSeconds: number;
  goodQuantity: number;
  totalQuantity: number;
  sourceRow: number;
}
export type StopType =
  | "Unplanned"
  | "Planned - Included in OEE"
  | "Planned - Not included in OEE";
export interface Downtime extends DataProvenance {
  date: string;
  product: string;
  group: string;
  cause: string;
  type: StopType;
  location: string;
  note: string;
  start: string;
  end: string;
  minutes: number;
  sourceRow: number;
}
export interface Parsed<T> {
  data: T[];
  report: QualityReport;
}
export const oeeAliases: Record<
  keyof Omit<Shift, "shift" | "sourceRow" | "provenance" | "factoryId">,
  string[]
> = {
  date: ["shiftDate"],
  oee: ["OEE"],
  availability: ["Availability"],
  performance: ["Performance"],
  quality: ["Quality"],
  goodSeconds: ["Sumof goodProductionTimeSec", "Sum of goodProdction"],
  slowSeconds: ["Sum of slowProductionTimeSec", "Sum of slowProduction"],
  plannedSeconds: ["Sumof plannedTime", "Sum of plannedTime"],
  idealQuantity: ["Sumof idealProductionQuantity", "Sum of idealQty"],
  plannedStopSeconds: ["Sum of plannedStopsTimeSec"],
  unplannedStopSeconds: ["Sum of unplannedStopsTimeSec"],
  goodQuantity: ["Sum of goodQty"],
  totalQuantity: ["Sum of totalQty"],
};
export const downtimeAliases: Record<
  keyof Omit<Downtime, "sourceRow" | "provenance" | "factoryId">,
  string[]
> = {
  date: ["Date"],
  product: ["Productcode", "Product code"],
  group: ["StopGroup", "Stop group"],
  cause: ["Stop"],
  type: ["StopType", "Stop type"],
  location: ["StopLocation", "Stop Location"],
  note: ["ExtraText", "Extra text"],
  start: ["StopStartTime", "Stop start time"],
  end: ["StopEndTime", "Stop end time"],
  minutes: ["StopDuration(min)", "Stop duration (min) (TTR)"],
};
export function normalizeDate(value: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value.trim());
  if (!match) throw Error("Очаквана дата M/D/YY или M/D/YYYY.");
  const month = Number(match[1]),
    day = Number(match[2]),
    year = Number(match[3]) + (match[3].length === 2 ? 2000 : 0);
  const result = new Date(Date.UTC(year, month - 1, day));
  if (
    result.getUTCFullYear() !== year ||
    result.getUTCMonth() !== month - 1 ||
    result.getUTCDate() !== day
  )
    throw Error("Невалидна календарна дата.");
  return result.toISOString().slice(0, 10);
}
export function normalizeNumber(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) throw Error("Липсва числова стойност.");
  // An explicit percent sign is scaled; a decimal comma is accepted only within a quoted CSV cell.
  const percent = trimmed.endsWith("%");
  const numeric = (percent ? trimmed.slice(0, -1) : trimmed)
    .trim()
    .replace(",", ".");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(numeric))
    throw Error("Невалидно число.");
  const result = Number(numeric) / (percent ? 100 : 1);
  if (!Number.isFinite(result)) throw Error("Числото трябва да е крайно.");
  return result;
}
/** A CSV as Excel saves it: UTF-8, "Unicode text" (UTF-16), or windows-1251 on a Bulgarian Windows. */
export async function csvText(file: Blob) {
  const bytes = await file.arrayBuffer(),
    [first, second] = new Uint8Array(bytes);
  try {
    return new TextDecoder(
      first === 0xff && second === 0xfe ? "utf-16le" : "utf-8",
      { fatal: true },
    ).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}
/** Which shift of the day a typed row is: "Смяна B · Елена" is B. */
export const shiftLetter = (name: string) =>
  (/^Смяна ([ABC])(?: ·|$)/.exec(name.trim())?.[1] ?? "") as "" | "A" | "B" | "C";
/** Written by public.add_shift: the minutes of a whole shift, without the hour. */
export const wholeShift = (r: { start: string; end: string; note: string }) =>
  r.start === r.end && r.note.startsWith("Смяна");
function timestamp(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value);
  if (!m || Number(m[4]) > 23 || Number(m[5]) > 59)
    throw Error("Невалидна времева отметка.");
  normalizeDate(`${Number(m[2])}/${Number(m[3])}/${m[1]}`);
  return value.replace(" ", "T"); // factory-local time, without invented timezone
}
function parse<T>(text: string, kind: DataKind): Parsed<T> {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: false,
  });
  const rows = parsed.data;
  // Papa Parse emits an extra synthetic record after the final line terminator.
  if (
    /(?:\r\n|\n|\r)$/.test(text) &&
    rows.at(-1)?.length === 1 &&
    rows.at(-1)?.[0] === ""
  )
    rows.pop();
  const header = rows.shift()?.map((v) => v.trim());
  if (!header?.length) throw Error("CSV файлът е празен.");
  const report: QualityReport = {
    records: 0,
    blankRows: 0,
    emptyColumns: 0,
    duplicates: 0,
    issues: [],
    rejected: 0,
  };
  const problem = (
    row: number,
    field: string,
    message: string,
    severity: "warning" | "error" = "warning",
  ) => report.issues.push({ row, field, message, severity });
  if (parsed.errors.length)
    throw Error(`Невалиден CSV: ${parsed.errors[0].message}`);
  header.forEach((h, index) => {
    if (!h && rows.every((row) => !row[index]?.trim())) report.emptyColumns++;
    else if (!h) throw Error(`Колона ${index + 1} съдържа данни, но няма име.`);
  });
  const aliases = kind === "oee" ? oeeAliases : downtimeAliases;
  const indices: Record<string, number> = {};
  for (const [key, names] of Object.entries(aliases)) {
    const matches = header.flatMap((h, i) => (names.includes(h) ? [i] : []));
    if (matches.length !== 1)
      throw Error(`Липсваща или повторена колона: ${names.join(" / ")}`);
    indices[key] = matches[0];
  }
  header.forEach((h, i) => {
    if (
      h &&
      !["DataOrigin", "FactoryId", "ShiftName"].includes(h) &&
      !Object.values(indices).includes(i)
    )
      problem(
        1,
        h,
        "Допълнителна колона: запазена в оригинала, не участва в KPI.",
      );
  });
  const seen = new Set<string>();
  const data: T[] = [];
  rows.forEach((row, i) => {
    const sourceRow = i + 2;
    if (row.every((value) => !value.trim())) {
      report.blankRows++;
      return;
    }
    const key = JSON.stringify(row.map((value) => value.trim()));
    if (seen.has(key)) {
      report.duplicates++;
      problem(
        sourceRow,
        "*",
        "Дублиран запис: запазен и включен; прегледайте преди импорт.",
      );
    }
    seen.add(key);
    try {
      if (row.length !== header.length)
        throw Error("Броят на полетата се различава от заглавието.");
      const fields = Object.fromEntries(
        Object.entries(indices).map(([field, index]) => [
          field,
          row[index]?.trim() ?? "",
        ]),
      );
      const date = normalizeDate(fields.date);
      const provenance: DataProvenance = header.includes("DataOrigin")
        ? {
            provenance:
              row[header.indexOf("DataOrigin")].trim().toLowerCase() ===
              "synthetic"
                ? "synthetic"
                : "unverified",
          }
        : {};
      if (header.includes("FactoryId"))
        provenance.factoryId = row[header.indexOf("FactoryId")].trim();
      if (kind === "oee") {
        const n = Object.fromEntries(
          Object.entries(fields)
            .filter(([k]) => k !== "date")
            .map(([k, v]) => [k, normalizeNumber(v)]),
        );
        for (const [field, value] of Object.entries(n)) {
          if (value < 0) throw Error(`Отрицателна стойност: ${field}`);
          if (
            ["oee", "availability", "performance", "quality"].includes(field) &&
            value > 1
          )
            problem(
              sourceRow,
              field,
              `${value * 100}% е над очаквания диапазон; стойността е запазена.`,
            );
        }
        if (
          ![n.goodQuantity, n.totalQuantity].every(Number.isInteger) ||
          n.goodQuantity > n.totalQuantity
        )
          throw Error("Невалидни произведени количества.");
        if (
          Math.abs(n.oee - n.availability * n.performance * n.quality) > 0.0002
        )
          problem(
            sourceRow,
            "oee",
            "Записаната ефективност (OEE) се разминава с A × P × Q над толеранса 0.0002.",
          );
        const shift = shiftLetter(row[header.indexOf("ShiftName")] ?? "");
        data.push({ ...n, date, ...(shift && { shift }), sourceRow, ...provenance } as T);
      } else {
        const minutes = normalizeNumber(fields.minutes);
        if (minutes < 0) throw Error("Отрицателна продължителност.");
        if (
          ![
            "Unplanned",
            "Planned - Included in OEE",
            "Planned - Not included in OEE",
          ].includes(fields.type)
        )
          throw Error("Непознат тип престой.");
        const start = timestamp(fields.start),
          end = timestamp(fields.end);
        if (end < start) throw Error("Краят на престоя е преди началото.");
        const delta = (Date.parse(end + "Z") - Date.parse(start + "Z")) / 60000;
        const byShift = wholeShift({ start, end, note: fields.note });
        if (Math.abs(delta - minutes) > 1.01 && !byShift)
          problem(
            sourceRow,
            "minutes",
            "Продължителността се разминава с времевите отметки.",
          );
        if ((!fields.location || fields.location === "-") && !byShift)
          problem(sourceRow, "location", "Неизвестна машина.");
        if (!fields.note)
          problem(
            sourceRow,
            "note",
            "Липсва бележка на оператора; записът е запазен.",
          );
        for (const field of ["product", "group", "cause"])
          if (!fields[field]) throw Error(`Липсва ${field}.`);
        data.push({
          ...fields,
          date,
          minutes,
          start,
          end,
          sourceRow,
          ...provenance,
        } as T);
      }
    } catch (error) {
      report.rejected++;
      problem(
        sourceRow,
        "*",
        error instanceof Error ? error.message : "Невалиден запис.",
        "error",
      );
    }
  });
  report.records = data.length;
  if (header.includes("DataOrigin"))
    report.sourceKind =
      data.length > 0 &&
      (data as DataProvenance[]).every((r) => r.provenance === "synthetic")
        ? "synthetic"
        : "unverified";
  if (header.includes("FactoryId"))
    report.factoryIds = [
      ...new Set(
        (data as DataProvenance[])
          .map((r) => r.factoryId)
          .filter((id): id is string => !!id),
      ),
    ];
  return { data, report };
}
export const parseOee = (text: string) => parse<Shift>(text, "oee");
export const parseDowntime = (text: string) =>
  parse<Downtime>(text, "downtime");
export function filterDates<T extends { date: string }>(
  rows: T[],
  from: string,
  to: string,
): T[] {
  return rows.filter(
    (row) => (!from || row.date >= from) && (!to || row.date <= to),
  );
}
export interface HistoricalFiles {
  before: { oee: string; downtime: string };
  after: { oee: string; downtime: string };
}
export const originalFiles: HistoricalFiles = {
  before: {
    oee: "/data/OEEdataset.csv",
    downtime: "/data/DowntimeDataset.csv",
  },
  after: {
    oee: "/data/OEEdataset_afterLSS.csv",
    downtime: "/data/DowntimeDataset_afterLSS.csv",
  },
};
export async function loadHistorical(files: HistoricalFiles = originalFiles) {
  const paths = [
    files.before.oee,
    files.after.oee,
    files.before.downtime,
    files.after.downtime,
  ];
  const texts = await Promise.all(
    paths.map(async (path) => {
      const response = await fetch(path);
      if (!response.ok) throw Error(`Неуспешно зареждане: ${path}`);
      return response.text();
    }),
  );
  return {
    before: { shifts: parseOee(texts[0]), stops: parseDowntime(texts[2]) },
    after: { shifts: parseOee(texts[1]), stops: parseDowntime(texts[3]) },
  };
}
export type Historical = Awaited<ReturnType<typeof loadHistorical>>;
