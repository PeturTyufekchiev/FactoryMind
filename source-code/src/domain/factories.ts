import {
  machineVisualTypes,
  defaultConfig,
  validateConfig,
  type SimConfig,
  type MachineVisual,
} from "./simulation";
import type { LineLayout, LayoutSettings } from "./layout";
import type { Period } from "./data";
import verde from "../generated/factory.verde-pack.json" with { type: "json" };
import lumos from "../generated/factory.lumos-led.json" with { type: "json" };
export interface FactoryProfile {
  about?: {
    description: string;
    unit: string;
    goal: string;
    quality: string;
    notes: string;
  };
  schemaVersion: 1;
  initialLayout?: LayoutSettings;
  sourceFactoryId?: string;
  layout?: LineLayout;
  id: string;
  name: string;
  lineName: string;
  sector: string;
  product: string;
  productVisual: "brick" | "led-bulb" | "part";
  source: {
    kind: "measured" | "synthetic" | "user";
    label: string;
    attribution: string;
    url?: string;
    license: string;
  };
  datasets: Record<Period, { label: string; oee: string; downtime: string }>;
  baseline: SimConfig;
  assumptions: string;
}
/** Companies saved before 2026-12-25 carry the English wording. */
export const licenseOf = ({ source }: FactoryProfile) =>
  source.license.startsWith("User provided")
    ? "Посочва се от собственика на данните"
    : source.license;
export const clayFactory: FactoryProfile = {
  schemaVersion: 1,
  id: "heavy-clay",
  name: "Heavy Clay",
  layout: "linear",
  lineName: "Линия за керамични тухли",
  sector: "Керамично производство",
  product: "Тухли",
  productVisual: "brick",
  source: {
    kind: "measured",
    label: "Реални измервания · Zenodo",
    attribution: "Panos Ntoas · Zenodo · CC BY 4.0",
    url: "https://zenodo.org/records/17855209",
    license: "CC BY 4.0",
  },
  datasets: {
    before: {
      label: "Преди LSS",
      oee: "/data/OEEdataset.csv",
      downtime: "/data/DowntimeDataset.csv",
    },
    after: {
      label: "След LSS",
      oee: "/data/OEEdataset_afterLSS.csv",
      downtime: "/data/DowntimeDataset_afterLSS.csv",
    },
  },
  baseline: {
    ...structuredClone(defaultConfig),
    factoryId: "heavy-clay",
    machines: defaultConfig.machines.map((m, i) => ({
      ...m,
      ...(m.id === "extruder"
        ? {
            manufacturer: "HÄNDLE",
            model: "Futura II E 56B/50",
            equipmentMode: "generic" as const,
          }
        : m.id === "packaging"
          ? {
              manufacturer: "FANUC",
              model: "M-410iC/185",
              equipmentMode: "generic" as const,
            }
          : {}),
      visual: (
        [
          "extruder",
          "cutter",
          "robot",
          "dryer",
          "kiln",
          "packaging",
        ] as MachineVisual[]
      )[i],
    })),
  },
  assumptions:
    "Машинните капацитети и топологията са допускания. Физическото време за сушене и изпичане не е моделирано. Симулаторът не е калибриран дигитален двойник.",
};
export const lumosFactory = lumos as FactoryProfile;
export const verdeFactory = verde as FactoryProfile;
export const builtinFactories = [clayFactory, lumosFactory, verdeFactory];
const visuals: readonly string[] = machineVisualTypes;
export function validateFactoryProfile(value: unknown): FactoryProfile {
  if (!value || typeof value !== "object")
    throw Error("Очаква се JSON обект за фабрика.");
  const p = value as FactoryProfile;
  if (
    p.schemaVersion !== 1 ||
    typeof p.id !== "string" ||
    !/^[a-z][a-z0-9-]{1,60}$/.test(p.id)
  )
    throw Error("Невалидна версия или идентификатор на фабриката.");
  for (const [key, label] of [
    ["name", "Име на фабриката"],
    ["lineName", "Име на линията"],
    ["sector", "Отрасъл"],
    ["product", "Продукт"],
    ["assumptions", "Допускания"],
  ] as const)
    if (typeof p[key] !== "string" || !p[key].trim() || p[key].length > 2000)
      throw Error(`Липсва или е невалидно поле: ${label}.`);
  if (
    p.sourceFactoryId !== undefined &&
    (typeof p.sourceFactoryId !== "string" ||
      !/^[a-z][a-z0-9-]{1,60}$/.test(p.sourceFactoryId))
  )
    throw Error("Невалиден идентификатор на изходните данни.");
  if (
    p.layout !== undefined &&
    !["linear", "u-shaped", "vertical", "grid"].includes(p.layout)
  )
    throw Error("Невалидна подредба на линията.");
  if (!["brick", "led-bulb", "part"].includes(p.productVisual))
    throw Error("Невалиден тип продукт за визуализация.");
  if (
    !p.source ||
    !["measured", "synthetic", "user"].includes(p.source.kind) ||
    ![p.source.label, p.source.attribution, p.source.license].every(
      (s) => typeof s === "string" && s.trim().length > 0,
    )
  )
    throw Error("Опишете произхода и лиценза на данните.");
  if (p.source.url && !/^https:\/\//.test(p.source.url))
    throw Error("Адресът на източника трябва да е HTTPS.");
  for (const period of ["before", "after"] as const) {
    const d = p.datasets?.[period];
    if (
      !d ||
      typeof d.label !== "string" ||
      !d.label.trim() ||
      ![d.oee, d.downtime].every(
        (path) =>
          typeof path === "string" &&
          /^\/data\/[a-zA-Z0-9_./-]+\.csv$/.test(path) &&
          !path.includes(".."),
      )
    )
      throw Error("Посочете два локални CSV набора за всеки период в /data/.");
  }
  if (
    p.baseline.gridMetersPerCell !== undefined &&
    (!Number.isFinite(p.baseline.gridMetersPerCell) ||
      p.baseline.gridMetersPerCell < 0.1 ||
      p.baseline.gridMetersPerCell > 25)
  )
    throw Error("Невалиден мащаб на грида.");
  validateConfig(p.baseline);
  if (
    p.layout === "grid" &&
    (p.baseline.machines.some((m) => !m.position) ||
      new Set(
        p.baseline.machines.map((m) => `${m.position?.col}:${m.position?.row}`),
      ).size !== p.baseline.machines.length)
  )
    throw Error("Всяка машина трябва да има отделна клетка в грида.");
  if (p.layout === "grid")
    for (const [i, m] of p.baseline.machines.slice(0, -1).entries()) {
      const next = p.baseline.machines[i + 1];
      if (!m.transport)
        throw Error("В грида задайте транспорт за всяка връзка.");
      if (
        m.transport.distanceMode !== "manual" &&
        Math.abs(
          m.transport.lengthMeters -
            (Math.abs(m.position!.col - next.position!.col) +
              Math.abs(m.position!.row - next.position!.row)) *
              (p.baseline.gridMetersPerCell ?? 1),
        ) > 0.001
      )
        throw Error("Дължината на лентата не съответства на грида.");
    }
  if (
    p.baseline.machines.some(
      (m) =>
        m.equipmentMode !== undefined &&
        !["generic", "exact"].includes(m.equipmentMode),
    )
  )
    throw Error("Невалиден режим на оборудването.");
  const unnamed = p.baseline.machines.findIndex(
    (m) =>
      typeof m.name !== "string" || !m.name.trim() || m.name.length > 60,
  );
  if (unnamed >= 0)
    throw Error(`Машина ${unnamed + 1} няма име или то е над 60 знака.`);
  const unknown = p.baseline.machines.find(
    (m) => m.equipmentMode === "exact" && !m.model?.trim(),
  );
  if (unknown)
    throw Error(
      `Въведете точния модел на „${unknown.name}“ или изберете базова машина.`,
    );
  if (
    p.baseline.machines.some((m) =>
      [m.model, m.manufacturer].some(
        (v) => v !== undefined && (typeof v !== "string" || v.length > 100),
      ),
    )
  )
    throw Error("Моделът и производителят трябва да са текст до 100 символа.");
  if (
    p.baseline.machines.some((m) => !m.visual || !visuals.includes(m.visual))
  )
    throw Error("Невалиден тип на машина.");
  if (p.baseline.factoryId && p.baseline.factoryId !== p.id)
    throw Error("Симулацията принадлежи на друга фабрика.");
  return structuredClone({
    ...p,
    baseline: { ...p.baseline, factoryId: p.id },
  });
}
export function readLocalFactories(
  key = "factorymind.factories",
): FactoryProfile[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(items)) return [];
    return items
      .flatMap((item) => {
        try {
          const p = validateFactoryProfile(item);
          return builtinFactories.some((f) => f.id === p.id) ? [] : [p];
        } catch {
          return [];
        }
      })
      .slice(0, 10);
  } catch {
    return [];
  }
}
