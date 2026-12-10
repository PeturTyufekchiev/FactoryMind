import {
  builtinFactories,
  clayFactory,
  lumosFactory,
  verdeFactory,
  validateFactoryProfile,
  type FactoryProfile,
} from "./factories";
import {
  parseOee,
  parseDowntime,
  type Historical,
  type Parsed,
  type Shift,
  type Downtime,
} from "./data";
import { normalizeBuffers, settingsFromProfile } from "./layout";
export type FileSlot =
  | "beforeOee"
  | "beforeDowntime"
  | "afterOee"
  | "afterDowntime";
export type BusinessFiles = Partial<
  Record<FileSlot, { name: string; text: string }>
>;
export const fileSlots: {
  key: FileSlot;
  label: string;
  kind: "oee" | "downtime";
  required: boolean;
}[] = [
  {
    key: "beforeOee",
    label: "Производствени смени · основен период",
    kind: "oee",
    required: true,
  },
  {
    key: "beforeDowntime",
    label: "Престои · основен период",
    kind: "downtime",
    required: false,
  },
  {
    key: "afterOee",
    label: "Производствени смени · сравнителен период",
    kind: "oee",
    required: false,
  },
  {
    key: "afterDowntime",
    label: "Престои · сравнителен период",
    kind: "downtime",
    required: false,
  },
];
export const businessTemplates = [
  {
    id: "heavy-clay",
    title: "Керамика и тухли",
    tag: "РЕАЛНИ ПУБЛИЧНИ ДАННИ",
    icon: "▥",
    description: "Екструзия, рязане, сушене и изпичане",
    profile: clayFactory,
  },
  {
    id: "lumos-led",
    title: "LED и електроника",
    tag: "СИНТЕТИЧНО ДЕМО",
    icon: "◈",
    description: "Платки, монтаж, драйвери и светлинен тест",
    profile: lumosFactory,
  },
  {
    id: "verde-pack",
    title: "Хартиени опаковки",
    tag: "СИНТЕТИЧНО ДЕМО",
    icon: "▱",
    description: "Подаване, щанцоване, печат и сгъване",
    profile: verdeFactory,
  },
  {
    id: "custom",
    title: "Друго производство",
    tag: "СОБСТВЕНИ ДАННИ",
    icon: "⊞",
    description: "Ваш продукт, ваши машини и CSV файлове",
    profile: null,
  },
];
export const csvHeaders = {
  oee: [
    "shiftDate",
    "OEE",
    "Availability",
    "Performance",
    "Quality",
    "Sumof goodProductionTimeSec",
    "Sum of slowProductionTimeSec",
    "Sumof plannedTime",
    "Sumof idealProductionQuantity",
    "Sum of plannedStopsTimeSec",
    "Sum of unplannedStopsTimeSec",
    "Sum of goodQty",
    "Sum of totalQty",
  ],
  downtime: [
    "Date",
    "Productcode",
    "StopGroup",
    "Stop",
    "StopType",
    "StopLocation",
    "ExtraText",
    "StopStartTime",
    "StopEndTime",
    "StopDuration(min)",
  ],
};
export function emptyParsed<T>(): Parsed<T> {
  return {
    data: [],
    report: {
      records: 0,
      blankRows: 0,
      emptyColumns: 0,
      duplicates: 0,
      issues: [],
      rejected: 0,
    },
  };
}
export function parseBusinessFiles(files: BusinessFiles): Historical {
  for (const slot of fileSlots.filter((s) => s.required))
    if (!files[slot.key]?.text.trim())
      throw Error(`Липсва файл: ${slot.label}.`);
  if (files.afterDowntime && !files.afterOee)
    throw Error(
      "Файлът с престои за втория период изисква и файл със смени за същия период.",
    );
  const total = new TextEncoder().encode(JSON.stringify(files)).byteLength;
  if (total > 15000000)
    throw Error("Общият размер на CSV файловете трябва да е до 15 MB.");
  const result = {} as Record<FileSlot, Parsed<Shift> | Parsed<Downtime>>;
  for (const slot of fileSlots) {
    const file = files[slot.key];
    if (!file) continue;
    if (!file.name.toLowerCase().endsWith(".csv"))
      throw Error(`${file.name}: нужен е CSV файл.`);
    const parsed =
      slot.kind === "oee" ? parseOee(file.text) : parseDowntime(file.text);
    if (parsed.report.rejected || !parsed.data.length)
      throw Error(
        `${file.name}: ${parsed.report.rejected} отхвърлени записа; първа грешка: ${parsed.report.issues.find((i) => i.severity === "error")?.message ?? "няма валидни записи"}.`,
      );
    result[slot.key] = parsed;
  }
  const ids = new Set(
    Object.values(result).flatMap((r) => r.report.factoryIds ?? []),
  );
  if (ids.size > 1)
    throw Error(
      "Файловете съдържат различни FactoryId. Не смесвайте данни на различни фабрики.",
    );
  return {
    before: {
      shifts: result.beforeOee as Parsed<Shift>,
      stops:
        (result.beforeDowntime as Parsed<Downtime>) ?? emptyParsed<Downtime>(),
    },
    after: {
      shifts: (result.afterOee as Parsed<Shift>) ?? emptyParsed<Shift>(),
      stops:
        (result.afterDowntime as Parsed<Downtime>) ?? emptyParsed<Downtime>(),
    },
  };
}
/** Whether any stops file came with the upload. */
export function stopsUploaded(files: BusinessFiles) {
  return Boolean(
    files.beforeDowntime?.text.trim() || files.afterDowntime?.text.trim(),
  );
}
export function detectedMachines(data: Historical) {
  return [
    ...new Set(
      [...data.before.stops.data, ...data.after.stops.data]
        .map((r) => r.location.trim())
        .filter((n) => n && n !== "-"),
    ),
  ].map((name, i) => ({
    id: `station-${i + 1}`,
    name,
    visual: "generic" as const,
    rate: 10,
    buffer: 10,
    mtbfMinutes: 0,
    repairMinutes: 5,
  }));
}

export const MIN_MACHINES = 2;
export const MAX_MACHINES = 20;

/** One more station with the same starting assumptions as a detected machine. */
export function newMachine(taken: readonly { id: string }[], name?: string) {
  const ids = new Set(taken.map((m) => m.id));
  let n = taken.length + 1;
  while (ids.has(`station-${n}`)) n++;
  return {
    id: `station-${n}`,
    name: name ?? `Машина ${n}`,
    visual: "generic" as const,
    rate: 10,
    buffer: 10,
    mtbfMinutes: 0,
    repairMinutes: 5,
  };
}

/** Stations to start from when no stops file names the machines. */
export function placeholderMachines(count: number) {
  const list: ReturnType<typeof newMachine>[] = [];
  for (let i = 0; i < count; i++) list.push(newMachine(list));
  return list;
}

export function buildBusinessProfile(options: {
  id: string;
  name: string;
  product: string;
  templateId: string;
  files?: BusinessFiles;
}): FactoryProfile {
  const template = builtinFactories.find((f) => f.id === options.templateId);
  const p = structuredClone(template ?? lumosFactory);
  p.id = options.id;
  p.baseline.factoryId = options.id;
  p.name = options.name.trim();
  p.product = options.product.trim();
  p.lineName = `Линия · ${p.product}`;
  p.layout = "linear";
  if (!p.name || p.name.length > 200 || !p.product || p.product.length > 100)
    throw Error(
      "Въведете име на фабриката (до 200 символа) и продукт (до 100).",
    );
  if (options.files) {
    const data = parseBusinessFiles(options.files);
    const entries = [
      data.before.shifts,
      data.before.stops,
      ...(options.files.afterOee ? [data.after.shifts, data.after.stops] : []),
    ].filter((r) => r.data.length);
    const allSynthetic = entries.every(
      (r) => r.report.sourceKind === "synthetic",
    );
    const fromStops = detectedMachines(data);
    // Without a stops file nothing names the machines, so the line starts with
    // placeholder stations that the administrator names and orders next.
    const machines = stopsUploaded(options.files)
      ? fromStops
      : placeholderMachines(3);
    if (machines.length < MIN_MACHINES || machines.length > MAX_MACHINES)
      throw Error(
        "Престоите трябва да посочват между 2 и 20 различни машини. Проверете StopLocation.",
      );
    p.baseline.machines = normalizeBuffers(machines);
    p.productVisual = template?.productVisual ?? "part";
    p.source = {
      kind: allSynthetic ? "synthetic" : "user",
      label: allSynthetic
        ? "Синтетични потребителски файлове"
        : "Потребителски данни · непроверен произход",
      attribution:
        "Качени от администратора. Проверете правата за използване и единиците.",
      license: "Посочва се от собственика на данните",
    };
    p.sourceFactoryId =
      data.before.shifts.report.factoryIds?.[0] ??
      data.before.stops.report.factoryIds?.[0];
    p.datasets = {
      before: {
        label: "Основен период",
        oee: `/data/imports/${p.id}/production.csv`,
        downtime: `/data/imports/${p.id}/downtime.csv`,
      },
      after: {
        label: options.files.afterOee
          ? "Сравнителен период"
          : "Няма втори период",
        oee: `/data/imports/${p.id}/production-comparison.csv`,
        downtime: `/data/imports/${p.id}/downtime-comparison.csv`,
      },
    };
    p.assumptions = stopsUploaded(options.files)
      ? "Машините са разпознати от колоната за оборудване. Редът, изображенията, скоростта 10 бр./мин., буферите 10 бр. и ремонтът 5 мин. са начални допускания, които трябва да се потвърдят. Случайните откази са изключени. Историческите данни не калибрират автоматично модела."
      : "Няма качен файл с престои, затова машините, редът и изображенията са въведени ръчно. Скоростта 10 бр./мин., буферите 10 бр. и ремонтът 5 мин. са начални допускания, които трябва да се потвърдят. Случайните откази са изключени. Историческите данни не калибрират автоматично модела.";
  } else {
    if (!template)
      throw Error("За собствено производство добавете CSV файловете.");
    p.sourceFactoryId = template.id;
  }
  p.initialLayout = settingsFromProfile(p);
  return validateFactoryProfile(p);
}
export function validateBusinessProfileData(
  profile: FactoryProfile,
  data: Historical,
) {
  const allowed = new Set(
    [profile.id, profile.sourceFactoryId].filter(Boolean),
  );
  for (const period of [data.before, data.after])
    for (const parsed of [period.shifts, period.stops])
      if (parsed.report.factoryIds?.some((id) => !allowed.has(id)))
        throw Error("CSV записите принадлежат на друга фабрика.");
}
export async function templateFiles(
  profile: FactoryProfile,
): Promise<BusinessFiles> {
  const files: BusinessFiles = {};
  for (const slot of fileSlots) {
    const path = slot.key.startsWith("before")
      ? profile.datasets.before
      : profile.datasets.after;
    const url = slot.kind === "oee" ? path.oee : path.downtime;
    const response = await fetch(url);
    if (!response.ok) throw Error("Демонстрационните файлове не се зареждат.");
    files[slot.key] = {
      name: url.split("/").pop()!,
      text: await response.text(),
    };
  }
  return files;
}
