import type { FactoryProfile } from "./factories";
import { validateFactoryProfile } from "./factories";
import type { MachineConfig, MachineVisual } from "./simulation";
export type LineLayout = "linear" | "u-shaped" | "vertical" | "grid";
export const layoutOptions: { id: LineLayout; label: string; hint: string }[] =
  [
    {
      id: "linear",
      label: "Права линия",
      hint: "Всички станции отляво надясно",
    },
    {
      id: "u-shaped",
      label: "U-образна линия",
      hint: "Два реда с връщане по долния ред",
    },
    {
      id: "vertical",
      label: "Вертикална линия",
      hint: "Станциите следват отгоре надолу",
    },
    {
      id: "grid",
      label: "Грид редактор",
      hint: "Свободни позиции с прилепване към клетки",
    },
  ];
export const machineVisualOptions = [
  ["conveyor", "Конвейер"],
  ["mixer", "Смесител"],
  ["tank", "Резервоар"],
  ["cnc", "CNC машина"],
  ["compressor", "Компресор"],
  ["inspection", "Инспекционна станция"],
  ["press", "Преса"],
  ["palletizer", "Палетизатор"],
  ["generic", "Универсална машина"],
  ["pcb", "Подготовка на платки"],
  ["led", "LED монтаж"],
  ["driver", "Електронен драйвер"],
  ["housing", "Сглобяване на корпус"],
  ["tester", "Тестова станция"],
  ["robot", "Робот"],
  ["extruder", "Екструдер / преса"],
  ["cutter", "Режеща машина"],
  ["dryer", "Сушилня"],
  ["kiln", "Пещ"],
  ["packaging", "Опаковане"],
  ["furnace", "Стъкловарна пещ"],
  ["forming", "IS формовъчен автомат"],
  ["lehr", "Отгряваща пещ (лер)"],
  ["silo", "Силоз за суровини"],
  ["filler", "Пълначна машина"],
  ["labeler", "Етикетираща машина"],
  ["shrink", "Термотунел"],
  ["wrapper", "Стреч опаковане"],
  ["injection", "Шприц машина"],
  ["welder", "Заваръчна клетка"],
  ["paint", "Бояджийска камера"],
  ["saw", "Банциг / циркуляр"],
  ["dough", "Тестомесачка"],
  ["pasteurizer", "Пастьоризатор"],
  ["washer", "Миячка за бутилки"],
  ["capper", "Затваряща машина"],
  ["laser", "Лазерно рязане"],
  ["pressbrake", "Абкант преса"],
  ["lathe", "Струг"],
  ["blowmolder", "Издухване на бутилки"],
  ["printer3d", "3D принтер"],
  ["router", "CNC рутер"],
  ["loom", "Тъкачен стан"],
  ["sewing", "Шевна станция"],
  ["printing", "Печатна машина"],
  ["crusher", "Трошачка"],
  ["agv", "Автономна количка"],
  ["boiler", "Индустриален котел"],
] as const;

/** Older factories have no pictures; their stations take the brick line's machines in order. */
const defaultVisuals: MachineVisual[] = [
  "extruder",
  "cutter",
  "robot",
  "dryer",
  "kiln",
  "packaging",
];
export function visualOf(machine: MachineConfig, index: number): MachineVisual {
  return machine.visual ?? defaultVisuals[index % defaultVisuals.length];
}

export type VisualGroup =
  | "processing"
  | "transport"
  | "storage"
  | "control"
  | "utilities";

/** Which catalog shelf each machine picture belongs to. */
export const machineVisualGroups: Record<string, VisualGroup> = {
  conveyor: "transport",
  robot: "transport",
  palletizer: "transport",
  packaging: "transport",
  filler: "transport",
  labeler: "transport",
  shrink: "transport",
  wrapper: "transport",
  tank: "storage",
  silo: "storage",
  compressor: "utilities",
  inspection: "control",
  tester: "control",
  washer: "transport",
  capper: "transport",
  agv: "transport",
  boiler: "utilities",
};

export const visualGroupLabels: [VisualGroup | "all", string][] = [
  ["all", "Всички"],
  ["processing", "Обработка"],
  ["transport", "Транспорт и опаковане"],
  ["storage", "Съхранение"],
  ["control", "Контрол"],
  ["utilities", "Спомагателно оборудване"],
];

/** Industry sets, so a glass plant finds its machines together. */
export const visualIndustries: [string, string, readonly string[]][] = [
  ["glass", "Стъкло и буркани", ["silo", "mixer", "furnace", "forming", "lehr", "inspection", "palletizer", "wrapper"]],
  ["clay", "Керамика и тухли", ["mixer", "extruder", "cutter", "dryer", "kiln", "packaging"]],
  ["electronics", "Електроника", ["pcb", "led", "driver", "housing", "tester"]],
  ["food", "Пълнене и опаковане", ["tank", "boiler", "pasteurizer", "washer", "filler", "capper", "labeler", "shrink", "palletizer", "wrapper"]],
  ["bakery", "Хлебни изделия", ["silo", "dough", "kiln", "packaging"]],
  ["metal", "Метал", ["saw", "laser", "pressbrake", "lathe", "cnc", "press", "welder", "paint", "robot", "agv"]],
  ["plastic", "Пластмаса", ["silo", "dryer", "injection", "blowmolder", "printer3d", "extruder"]],
  ["wood", "Дърво и мебели", ["saw", "router", "press", "paint", "packaging"]],
  ["textile", "Текстил и облекло", ["loom", "cutter", "sewing", "inspection", "packaging"]],
  ["paper", "Хартия и печат", ["printing", "cutter", "packaging", "palletizer", "agv"]],
  ["raw", "Добив и рециклиране", ["crusher", "conveyor", "silo", "inspection"]],
];
export interface LayoutSettings {
  gridMetersPerCell?: number;
  layout: LineLayout;
  product: string;
  productVisual: FactoryProfile["productVisual"];
  lineName: string;
  machines: MachineConfig[];
}
export function settingsFromProfile(p: FactoryProfile): LayoutSettings {
  return structuredClone({
    layout: p.layout ?? "linear",
    ...(p.baseline.gridMetersPerCell !== undefined
      ? { gridMetersPerCell: p.baseline.gridMetersPerCell }
      : {}),
    product: p.product,
    productVisual: p.productVisual,
    lineName: p.lineName,
    machines: p.baseline.machines,
  });
}
// A buffer belongs to the output of a station. Moving the former last station
// into the line needs a finite buffer; 10 is an explicit editable assumption.
export function normalizeBuffers(machines: MachineConfig[]): MachineConfig[] {
  return machines.map((m, i) => ({
    ...m,
    buffer: i === machines.length - 1 ? 0 : Math.max(1, m.buffer || 10),
    ...(i === machines.length - 1 ? { transport: undefined } : {}),
  }));
}
export function applyLayout(
  p: FactoryProfile,
  s: LayoutSettings,
): FactoryProfile {
  const machines =
    s.layout === "grid"
      ? syncGridTransport(s.machines, s.gridMetersPerCell ?? 1)
      : s.machines;
  return validateFactoryProfile({
    ...p,
    layout: s.layout,
    product: s.product,
    productVisual: s.productVisual,
    lineName: s.lineName,
    baseline: {
      ...p.baseline,
      ...(s.layout === "grid" || s.gridMetersPerCell !== undefined
        ? { gridMetersPerCell: s.gridMetersPerCell ?? 1 }
        : {}),
      machines,
    },
  });
}
/** Moves several machines as one block: they keep their order and land where the target stood (after it when moving down). */
export function moveMachines(
  machines: MachineConfig[],
  indices: number[],
  to: number,
) {
  const picked = [...new Set(indices)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < machines.length)
    .sort((a, b) => a - b);
  if (
    !picked.length ||
    !Number.isInteger(to) ||
    to < 0 ||
    to >= machines.length ||
    picked.includes(to)
  )
    return structuredClone(machines);
  const block = picked.map((i) => machines[i]);
  const rest = machines.filter((_, i) => !picked.includes(i));
  const at = rest.indexOf(machines[to]) + (picked[0] < to ? 1 : 0);
  return normalizeBuffers(
    structuredClone([...rest.slice(0, at), ...block, ...rest.slice(at)]),
  );
}
export function moveMachine(
  machines: MachineConfig[],
  from: number,
  to: number,
) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < 0 ||
    from >= machines.length ||
    to >= machines.length
  )
    return structuredClone(machines);
  const next = structuredClone(machines);
  const [m] = next.splice(from, 1);
  next.splice(to, 0, m);
  return normalizeBuffers(next);
}
export interface Point {
  x: number;
  y: number;
}
export function lineGeometry(
  count: number,
  layout: LineLayout = "linear",
  machines?: MachineConfig[],
) {
  if (!Number.isInteger(count) || count < 2 || count > 20)
    throw Error("Нужни са между 2 и 20 машини.");
  if (layout === "grid") {
    const cells = gridPositions(
      machines ?? Array.from({ length: count }, () => ({}) as MachineConfig),
    );
    const positions = cells.map((p) => ({
      x: 100 + p.col * 300,
      y: 150 + p.row * 300,
    }));
    const width = Math.max(640, ...positions.map((p) => p.x + 130)),
      height = Math.max(310, ...positions.map((p) => p.y + 150));
    const routes = positions.slice(0, -1).map((a, i) => {
      const b = positions[i + 1];
      return a.y === b.y
        ? [
            { x: a.x + Math.sign(b.x - a.x) * 48, y: a.y + 23 },
            { x: b.x - Math.sign(b.x - a.x) * 48, y: b.y + 23 },
          ]
        : [
            { x: a.x + 48, y: a.y + 23 },
            { x: a.x + 78, y: a.y + 23 },
            { x: a.x + 78, y: b.y + 23 },
            { x: b.x + 48, y: b.y + 23 },
          ];
    });
    return { width, height, positions, routes };
  }
  const columns =
    layout === "vertical"
      ? 1
      : layout === "u-shaped"
        ? Math.ceil(count / 2)
        : count;
  let width = layout === "vertical" ? 380 : Math.max(640, columns * 180 + 34);
  const rows = layout === "vertical" ? count : layout === "u-shaped" ? 2 : 1;
  const height = rows * 300 + 10;
  let positions = Array.from({ length: count }, (_, i) => {
    if (layout === "vertical") return { x: 150, y: 160 + i * 300 };
    const row = layout === "u-shaped" && i >= columns ? 1 : 0;
    const col = row ? columns - 1 - (i - columns) : i;
    return {
      x: columns === 1 ? width / 2 : 95 + (col * (width - 190)) / (columns - 1),
      y: 160 + row * 300,
    };
  });
  if (
    layout === "linear" &&
    machines?.some((m) => (m.transport?.lengthMeters ?? 0) > 0)
  ) {
    let x = 95;
    positions = machines.map((m, i) => {
      const p = { x, y: 160 };
      if (i < machines.length - 1)
        x +=
          180 + Math.min(240, Math.sqrt(m.transport?.lengthMeters ?? 0) * 20);
      return p;
    });
    width = x + 95;
  }
  const routes = positions.slice(0, -1).map((a, i) => {
    const b = positions[i + 1];
    if (a.y === b.y) {
      const direction = b.x > a.x ? 1 : -1;
      return [
        { x: a.x + direction * 48, y: a.y + 23 },
        { x: b.x - direction * 48, y: b.y + 23 },
      ];
    }
    return [
      { x: a.x + 48, y: a.y + 23 },
      { x: a.x + 78, y: a.y + 23 },
      { x: b.x + 78, y: b.y + 23 },
      { x: b.x + 48, y: b.y + 23 },
    ];
  });
  return { width, height, positions, routes };
}
export function routePath(points: Point[]) {
  return points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ");
}
export function readLayoutSettings(
  key: string,
  profiles: FactoryProfile[],
): Record<string, LayoutSettings> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return Object.fromEntries(
      profiles.flatMap((p) => {
        const value = (raw as Record<string, LayoutSettings>)[p.id];
        if (!value) return [];
        try {
          return [[p.id, settingsFromProfile(applyLayout(p, value))]];
        } catch {
          return [];
        }
      }),
    );
  } catch {
    return {};
  }
}

export function gridPositions(machines: MachineConfig[]) {
  const occupied = new Set<string>();
  return machines.map((m, i) => {
    let p = m.position;
    if (!p || occupied.has(`${p.col}:${p.row}`)) {
      let slot = i;
      while (occupied.has(`${slot % 12}:${Math.floor(slot / 12)}`)) slot++;
      p = { col: slot % 12, row: Math.floor(slot / 12) };
    }
    occupied.add(`${p.col}:${p.row}`);
    return { ...p };
  });
}
export function syncGridTransport(
  machines: MachineConfig[],
  metersPerCell: number,
): MachineConfig[] {
  if (
    !Number.isFinite(metersPerCell) ||
    metersPerCell < 0.1 ||
    metersPerCell > 25
  )
    throw Error("Размерът на клетка трябва да е от 0.1 до 25 метра.");
  const positions = gridPositions(machines);
  return machines.map((m, i) => {
    if (i === machines.length - 1)
      return { ...m, position: positions[i], transport: undefined };
    const a = positions[i],
      b = positions[i + 1],
      mode = m.transport?.distanceMode ?? "grid";
    return {
      ...m,
      position: a,
      transport: {
        lengthMeters:
          mode === "manual"
            ? m.transport!.lengthMeters
            : Math.round(
                (Math.abs(a.col - b.col) + Math.abs(a.row - b.row)) *
                  metersPerCell *
                  1000,
              ) / 1000,
        speedMetersPerMinute: m.transport?.speedMetersPerMinute ?? 30,
        distanceMode: mode,
      },
    };
  });
}
