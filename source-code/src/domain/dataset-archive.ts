import Papa from "papaparse";
import { csvHeaders } from "./onboarding";
const fields = {
  oee: [
    "shift_date",
    "oee",
    "availability",
    "performance",
    "quality",
    "good_seconds",
    "slow_seconds",
    "planned_seconds",
    "ideal_quantity",
    "planned_stop_seconds",
    "unplanned_stop_seconds",
    "good_quantity",
    "total_quantity",
  ],
  downtime: [
    "shift_date",
    "product",
    "stop_group",
    "cause",
    "stop_type",
    "location",
    "operator_note",
    "started_at",
    "ended_at",
    "duration_minutes",
  ],
};
function sourceDate(value: unknown) {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!date) throw Error("Невалидна календарна дата.");
  return `${Number(date[2])}/${Number(date[3])}/${date[1]}`;
}
function sourceTime(value: unknown) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::00(?:\.0+)?)?$/.exec(
    String(value),
  );
  if (!match) throw Error("Архивната времева точност изисква преглед.");
  return match[1] + " " + match[2];
}
/** This is a derived CSV, never a claim to recover the original byte stream/checksum. */
export function archiveCsv(
  kind: "oee" | "downtime",
  rows: Record<string, unknown>[],
  metadata: { datasetId: string; factoryId: string; synthetic: boolean },
) {
  if (!rows.length || rows.length > 20000)
    throw Error("Невалиден брой архивни записи.");
  return Papa.unparse({
    fields: [
      ...csvHeaders[kind],
      "DataOrigin",
      "FactoryId",
      "ArchiveDatasetId",
      "ArchiveSourceRow",
    ],
    data: rows.map((row) => [
      ...fields[kind].map((key) =>
        key === "shift_date"
          ? sourceDate(row[key])
          : key === "started_at" || key === "ended_at"
            ? sourceTime(row[key])
            : (row[key] ?? ""),
      ),
      metadata.synthetic ? "synthetic" : "unverified",
      metadata.factoryId,
      metadata.datasetId,
      row.source_row,
    ]),
  });
}
