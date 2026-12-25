export type AssetData = Record<string, string | number | number[] | null>;
export interface Asset {
  id: string;
  workspace_id: string;
  machine_id: string;
  name: string;
  manufacturer: string;
  model: string;
  active: boolean;
  revision: number;
  data: AssetData;
  created_at: string;
}
export interface Incident {
  id: string;
  asset_id: string;
  occurred_at: string;
  code: string;
  description: string;
  symptoms: string;
  severity: string;
  notes: string;
  photo?: string;
}
export interface WorkOrder {
  id: string;
  number: number;
  workspace_id: string;
  asset_id: string;
  incident_id: string | null;
  type: string;
  title: string;
  description: string;
  assignee_id: string | null;
  due_at: string | null;
  start_at: string | null;
  priority: string;
  status: string;
  notes: string;
  recurrence_days: number | null;
  created_at: string;
  completed_at: string | null;
  labor_hours: number | null;
  duration_hours: number | null;
  final_cause: string | null;
  solution: string | null;
}
export interface Part {
  id: string;
  workspace_id: string;
  name: string;
  catalogue: string;
  manufacturer: string;
  category: string;
  compatible_assets: string[];
  quantity: number;
  minimum: number;
  supplier: string;
  contact: string;
  lead_days: number | null;
  location: string;
  photo?: string;
}
export interface Reservation {
  job_id: string;
  part_id: string;
  quantity: number;
}
export interface Observation {
  id: string;
  asset_id: string;
  measured_at: string;
  metric: string;
  value: number;
  unit: string;
  source: string;
}
export interface Knowledge {
  id: string;
  workspace_id: string;
  job_id: string | null;
  manufacturer: string;
  model: string;
  code: string;
  category: string;
  symptoms: string;
  cause: string;
  solution: string;
  confirmed: boolean;
  confirmed_at: string | null;
  created_at: string;
}
export interface MaintenanceNotice {
  id: string;
  asset_id: string | null;
  part_id: string | null;
  job_id: string | null;
  category: string;
  title: string;
  priority: string;
  dedup_key: string;
  created_at: string;
}
/** The notices that pop up: when the app opens only breakdowns, afterwards everything new.
 * Breakdowns come first and all stay; of the rest the bell keeps what does not fit. */
export function popUps<N extends MaintenanceNotice>(
  waiting: N[],
  fresh: N[],
  opening: boolean,
) {
  const all = [
      ...fresh.filter((n) => !opening || n.category === "incident"),
      ...waiting,
    ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    urgent = all.filter((n) => n.category === "incident");
  return [
    ...urgent,
    ...all.filter((n) => n.category !== "incident").slice(0, 3),
  ];
}
export interface Cost {
  job_id: string;
  currency: string;
  parts: number | null;
  labor: number | null;
  external: number | null;
  transport: number | null;
  extra: number | null;
  estimated_loss: number | null;
  parts_snapshot: {
    name: string;
    quantity: number;
    unitPrice: number | null;
  }[];
}
export interface Purchase {
  id: string;
  part_id: string;
  quantity: number;
  expected_at: string | null;
  status: string;
  note: string;
  created_at: string;
}
export const statuses: Record<string, string> = {
  new: "Нова",
  planned: "Планирана",
  progress: "В процес",
  parts: "Изчаква части",
  external: "Външен сервиз",
  completed: "Завършена",
  cancelled: "Отменена",
};
export const priorities: Record<string, string> = {
  low: "Нисък",
  medium: "Среден",
  high: "Висок",
  critical: "Критичен",
};
export const jobTypes: Record<string, string> = {
  repair: "Аварийна",
  preventive: "Профилактика",
  inspection: "Проверка",
};
export const metrics: Record<string, string> = {
  hours: "Натрупани часове",
  temperature: "Температура",
  vibration: "Вибрации",
  energy: "Енергия",
  speed: "Скорост",
};
export const purchaseStatuses: Record<string, string> = {
  requested: "Заявена",
  approved: "Одобрена",
  ordered: "Поръчана от служител",
  received: "Доставена",
  cancelled: "Отменена",
};
export function numeric(data: AssetData, key: string) {
  const value = data[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
export function text(data: AssetData, key: string) {
  return typeof data[key] === "string" ? (data[key] as string) : "";
}
/** Whole days from today on the user's own clock. */
export function daysUntil(value: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return Math.ceil(
    (Date.parse(value + "T00:00:00Z") -
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
      86400000,
  );
}
export function stockState(part: Part, reservations: Reservation[]) {
  const reserved = reservations
    .filter((r) => r.part_id === part.id)
    .reduce((s, r) => s + Number(r.quantity), 0);
  const available = Number(part.quantity) - reserved;
  const minimum = Number(part.minimum);
  return {
    reserved,
    available,
    status:
      available <= 0
        ? "Изчерпана"
        : available <= minimum
          ? "Критична"
          : available <= minimum * 1.5
            ? "Намаляваща"
            : "Достатъчна",
    order: Math.max(0, Math.ceil(minimum * 2 - available)),
  };
}
export function serviceDueDate(asset: Asset) {
  const explicit = text(asset.data, "nextService"),
    last = text(asset.data, "lastServiceDate");
  // A date the last service has already passed was served by it.
  if (explicit && explicit > last) return explicit;
  const interval = numeric(asset.data, "serviceDays");
  if (!last || interval === null || interval <= 0) return "";
  const date = new Date(last + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + interval);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "";
}
export function assessCondition(
  asset: Asset,
  observations: Observation[],
  now = new Date(),
) {
  let risk = -1,
    cause = "";
  const reasons: string[] = [];
  const escalate = (level: number, reason: string) => {
    if (level > risk) cause = reason;
    risk = Math.max(risk, level);
    reasons.push(reason);
  };
  const date = daysUntil(serviceDueDate(asset), now);
  if (date !== null) {
    if (date < 0) escalate(3, "Просрочена въведена профилактика");
    else if (date <= 7) escalate(1, "Профилактика в следващите 7 дни");
    else escalate(0, "Календарният срок не е достигнат");
  }
  const hours = numeric(asset.data, "hours"),
    interval = numeric(asset.data, "serviceHours"),
    last = numeric(asset.data, "lastServiceHours");
  if (hours !== null && interval !== null && interval > 0 && last !== null) {
    const left = last + interval - hours;
    if (left <= 0) escalate(3, "Достигнат въведен сервизен интервал по часове");
    else if (left <= interval * 0.1)
      escalate(
        1,
        "Остават до 10% от въведения интервал — предупредително правило",
      );
    else escalate(0, "Часовият интервал не е достигнат");
  }
  for (const [metric, key] of [
    ["temperature", "temperatureLimit"],
    ["vibration", "vibrationLimit"],
  ]) {
    const limit = numeric(asset.data, key);
    const observation = observations
      .filter((o) => o.asset_id === asset.id && o.metric === metric)
      .sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0];
    if (limit === null || !observation) continue;
    if (observation.unit !== (metric === "temperature" ? "°C" : "mm/s")) {
      reasons.push(
        `${metrics[metric]}: несъвместима единица, измерването не се сравнява с прага`,
      );
      continue;
    }
    const age = now.getTime() - Date.parse(observation.measured_at);
    if (age > 7 * 86400000 || age < 0) {
      reasons.push(`${metrics[metric]}: липсва актуално измерване в последните 7 дни`);
      continue;
    }
    if (Number(observation.value) >= limit)
      escalate(
        3,
        `${metrics[metric]}: въведеният праг е достигнат (${observation.value} ${observation.unit}; източник: ${observation.source})`,
      );
    else if (Number(observation.value) >= limit * 0.9)
      escalate(
        2,
        `${metrics[metric]}: над 90% от въведения праг — предупредително правило`,
      );
    else escalate(0, `${metrics[metric]}: под въведения праг според последния запис`);
  }
  return {
    risk,
    label: [
      "Недостатъчно данни",
      "Нормално по наличните правила",
      "Необходимо внимание",
      "Повишен риск",
      "Необходима техническа проверка",
    ][risk + 1],
    reasons,
    /** The reason behind the risk; the others may all be good news. */
    cause,
  };
}
/** What waits for someone in the workshop. */
export function waitingService(
  data: {
    assets: Asset[];
    incidents: Incident[];
    jobs: WorkOrder[];
    parts: Part[];
    reservations: Reservation[];
    observations: Observation[];
  },
  now = new Date(),
) {
  const open = data.jobs.filter(
    (j) => !["completed", "cancelled"].includes(j.status),
  );
  const due = open
    .filter((j) => j.due_at)
    .sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!));
  return {
    // A breakdown ends with its repair. One that nobody made a task for cannot be
    // closed in the app, so after two weeks it is history and stops calling.
    breakdowns: data.incidents
      .filter((i) => {
        const repairs = data.jobs.filter((j) => j.incident_id === i.id);
        if (repairs.some((j) => j.status === "completed")) return false;
        return (
          repairs.some((j) => open.includes(j)) ||
          now.getTime() - Date.parse(i.occurred_at) < 14 * 86400000
        );
      })
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
    overdue: due.filter((j) => Date.parse(j.due_at!) < now.getTime()),
    checks: data.assets
      .filter((a) => a.active)
      .map((asset) => ({ asset, ...assessCondition(asset, data.observations, now) }))
      .filter((c) => c.risk === 3),
    stock: data.parts
      .map((part) => ({ part, status: stockState(part, data.reservations).status }))
      .filter((s) => ["Изчерпана", "Критична"].includes(s.status)),
    open,
    next: due.find((j) => Date.parse(j.due_at!) >= now.getTime()),
  };
}
export function similarKnowledge(
  asset: Asset,
  incident: Incident,
  knowledge: Knowledge[],
) {
  const words = (incident.symptoms + " " + incident.description)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 3);
  return knowledge
    .filter(
      (k) =>
        k.manufacturer === asset.manufacturer &&
        k.model === asset.model &&
        asset.model.trim(),
    )
    .map((k) => ({
      record: k,
      score:
        (incident.code && incident.code === k.code ? 10 : 0) +
        words.filter((w) =>
          (k.symptoms + " " + k.cause).toLowerCase().includes(w),
        ).length,
    }))
    .filter((k) => k.score > 0)
    .sort(
      (a, b) =>
        Number(b.record.confirmed) - Number(a.record.confirmed) ||
        b.score - a.score,
    )
    .slice(0, 5);
}
export function actualCost(cost: Cost) {
  const values = [
    cost.parts,
    cost.labor,
    cost.external,
    cost.transport,
    cost.extra,
  ];
  return values.some((v) => v === null)
    ? null
    : values.reduce<number>((sum, v) => sum + Number(v), 0);
}
export interface ReplacementInput {
  years: number;
  repairInitial: number;
  newPrice: number;
  installation: number;
  sale: number;
  annualRepair: number;
  newAnnualRepair: number;
  annualEnergy: number;
  newAnnualEnergy: number;
  energyPrice: number;
  annualOutput: number;
  newAnnualOutput: number;
  margin: number;
  discount: number;
  remainingLife: number;
  newLife: number;
}
export function compareReplacement(input: ReplacementInput) {
  for (const value of Object.values(input))
    if (!Number.isFinite(value) || value < 0)
      throw Error("Всички параметри трябва да са крайни неотрицателни числа.");
  if (![1, 3, 5, 10].includes(input.years) || input.discount > 1)
    throw Error("Невалиден период или дисконтов процент.");
  if (input.years > input.remainingLife || input.years > input.newLife)
    throw Error(
      "Периодът надвишава въведения остатъчен живот. Намалете периода или обосновете по-дълъг живот.",
    );
  const repairAnnual =
    input.annualRepair + input.annualEnergy * input.energyPrice;
  const replaceAnnual =
    input.newAnnualRepair + input.newAnnualEnergy * input.energyPrice;
  const investment = input.newPrice + input.installation - input.sale;
  const extraInvestment = investment - input.repairInitial;
  const outputBenefit =
    (input.newAnnualOutput - input.annualOutput) * input.margin;
  const annualSaving = repairAnnual - replaceAnnual + outputBenefit;
  const years = Array.from({ length: input.years }, (_, i) => ({
    year: i + 1,
    repair: input.repairInitial + repairAnnual * (i + 1),
    replace: investment + replaceAnnual * (i + 1),
    netBenefit: -extraInvestment + annualSaving * (i + 1),
  }));
  const net = -extraInvestment + annualSaving * input.years;
  const npv =
    -extraInvestment +
    years.reduce(
      (s, r) => s + annualSaving / (1 + input.discount) ** r.year,
      0,
    );
  return {
    years,
    repairTco: years.at(-1)!.repair,
    replaceTco: years.at(-1)!.replace,
    annualSaving,
    net,
    npv,
    roi: extraInvestment > 0 ? net / extraInvestment : null,
    payback:
      extraInvestment <= 0
        ? 0
        : annualSaving > 0
          ? extraInvestment / annualSaving
          : null,
  };
}
export function jobConflict(
  job: Pick<
    WorkOrder,
    "id" | "asset_id" | "assignee_id" | "start_at" | "due_at"
  >,
  jobs: WorkOrder[],
) {
  if (!job.start_at || !job.due_at) return [];
  return jobs.filter(
    (j) =>
      j.id !== job.id &&
      !["completed", "cancelled"].includes(j.status) &&
      j.start_at &&
      j.due_at &&
      (j.asset_id === job.asset_id ||
        (!!job.assignee_id && j.assignee_id === job.assignee_id)) &&
      Date.parse(j.start_at) < Date.parse(job.due_at!) &&
      Date.parse(j.due_at) > Date.parse(job.start_at!),
  );
}

export type CalendarView = "day" | "week" | "month";
/** 0 for Monday. Days are "2026-12-23", counted in UTC so no clock change can skip one. */
export const weekday = (day: string) => (new Date(day).getUTCDay() + 6) % 7;
const addDays = (day: string, count: number) =>
  new Date(Date.parse(day) + count * 86400000).toISOString().slice(0, 10);
const daysInMonth = (day: string) =>
  new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0)).getUTCDate();
/** The days on screen: the day itself, its week from Monday, or its month. */
export function calendarDays(day: string, view: CalendarView) {
  const first =
      view === "month"
        ? day.slice(0, 8) + "01"
        : view === "week"
          ? addDays(day, -weekday(day))
          : day,
    count = view === "month" ? daysInMonth(day) : view === "week" ? 7 : 1;
  return Array.from({ length: count }, (_, i) => addDays(first, i));
}
/** The same day one screen further; from the 31st it lands on the last day of a shorter month. */
export function stepCalendar(day: string, view: CalendarView, by: 1 | -1) {
  if (view !== "month") return addDays(day, by * (view === "week" ? 7 : 1));
  const first =
    by > 0
      ? addDays(day.slice(0, 8) + "01", daysInMonth(day))
      : addDays(day.slice(0, 8) + "01", -1).slice(0, 8) + "01";
  return addDays(first, Math.min(+day.slice(8), daysInMonth(first)) - 1);
}

/** Where each list of the maintenance page is read. Rows that do not carry the
 * company themselves name the parent row that does; `money` is for administrators. */
export const maintenanceLists = {
  assets: { table: "asset_passports" },
  incidents: { table: "asset_incidents" },
  jobs: { table: "work_orders" },
  parts: { table: "spare_parts" },
  reservations: { table: "part_reservations", key: ["job_id", "part_id"], parent: "work_orders" },
  observations: { table: "asset_observations", parent: "asset_passports" },
  knowledge: { table: "maintenance_knowledge" },
  notices: { table: "maintenance_notifications" },
  reads: { table: "notification_reads", key: ["notification_id", "user_id"], parent: "maintenance_notifications" },
  costs: { table: "maintenance_costs", key: ["job_id"], parent: "work_orders", money: true },
  prices: { table: "part_prices", key: ["part_id"], parent: "spare_parts", money: true },
  finance: { table: "asset_finance", key: ["asset_id"], parent: "asset_passports", money: true },
  movements: { table: "stock_movements", parent: "spare_parts" },
  purchases: { table: "purchase_requests" },
  votes: { table: "knowledge_votes", key: ["knowledge_id", "user_id"], parent: "maintenance_knowledge" },
} satisfies Record<string, { table: string; key?: string[]; parent?: string; money?: boolean }>;
export type MaintenanceList = keyof typeof maintenanceLists;
/** The lists each action changes in the database; proven in maintenance-lists.test.ts. */
export const changedBy: Record<string, MaintenanceList[]> = {
  save_asset_passport: ["assets", "finance"],
  record_asset_observation: ["observations", "assets"],
  register_asset_incident: ["incidents", "notices"],
  save_work_order: ["jobs", "reservations"],
  reserve_job_part: ["reservations"],
  complete_work_order: ["jobs", "assets", "parts", "movements", "reservations", "costs"],
  set_job_costs: ["costs"],
  attach_work_order_file: [],
  save_spare_part: ["parts", "prices"],
  set_part_price_source: ["prices"],
  move_spare_part: ["parts", "movements"],
  request_spare_purchase: ["purchases"],
  update_spare_purchase: ["purchases", "parts", "movements"],
  publish_repair_knowledge: ["knowledge"],
  confirm_repair_knowledge: ["knowledge"],
  vote_repair_knowledge: ["votes"],
  refresh_maintenance_alerts: ["notices"],
  mark_maintenance_notification: ["reads"],
};
