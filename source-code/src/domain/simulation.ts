export type MachineState =
  | "running"
  | "idle"
  | "warning"
  | "breakdown"
  | "maintenance"
  | "blocked"
  | "starved";
export const machineVisualTypes = [
  "extruder",
  "cutter",
  "robot",
  "dryer",
  "kiln",
  "packaging",
  "pcb",
  "led",
  "driver",
  "housing",
  "tester",
  "generic",
  "conveyor",
  "mixer",
  "tank",
  "cnc",
  "compressor",
  "inspection",
  "press",
  "palletizer",
  "furnace",
  "forming",
  "lehr",
  "silo",
  "filler",
  "labeler",
  "shrink",
  "wrapper",
  "injection",
  "welder",
  "paint",
  "saw",
  "dough",
  "pasteurizer",
  "washer",
  "capper",
  "laser",
  "pressbrake",
  "lathe",
  "blowmolder",
  "printer3d",
  "router",
  "loom",
  "sewing",
  "printing",
  "crusher",
  "agv",
  "boiler",
] as const;
export type MachineVisual = (typeof machineVisualTypes)[number];
export interface ConveyorConfig {
  lengthMeters: number;
  speedMetersPerMinute: number;
  distanceMode?: "grid" | "manual";
}
export interface TransitLink {
  inFlight: number;
  arrivals: Record<string, number>;
}
export const ENGINE_VERSION = "1.1-transport";
export interface MachineConfig {
  position?: { col: number; row: number };
  transport?: ConveyorConfig;
  id: string;
  name: string;
  equipmentMode?: "generic" | "exact";
  manufacturer?: string;
  model?: string;
  rate: number;
  buffer: number;
  mtbfMinutes: number;
  repairMinutes: number;
  visual?: MachineVisual;
}
export interface ScenarioBreakdown { machineId: string; atSecond: number; repairMinutes: number }
export interface SimConfig {
  scenarioBreakdown?: ScenarioBreakdown;
  gridMetersPerCell?: number;
  machines: MachineConfig[];
  durationMinutes: number;
  scrapRate: number;
  seed: number;
  factoryId?: string;
}
export interface MachineRuntime {
  state: MachineState;
  credit: number;
  repairRemaining: number;
  maintenanceRemaining: number;
  processed: number;
  downSeconds: number;
  failures: number;
}
export interface SimState {
  transit?: TransitLink[];
  seconds: number;
  introduced: number;
  good: number;
  scrap: number;
  buffers: number[];
  machines: MachineRuntime[];
  rng: number;
  qualityRng: number;
  affectedSeconds: number;
  history: { minute: number; good: number; scrap: number }[];
}
export const defaultConfig: SimConfig = {
  durationMinutes: 60,
  scrapRate: 0.02,
  seed: 42,
  machines: [
    {
      id: "extruder",
      name: "Екструзия",
      rate: 48,
      buffer: 80,
      mtbfMinutes: 120,
      repairMinutes: 4,
    },
    {
      id: "cutter",
      name: "Рязане",
      rate: 52,
      buffer: 60,
      mtbfMinutes: 100,
      repairMinutes: 3,
    },
    {
      id: "hacking",
      name: "Подреждане",
      rate: 44,
      buffer: 100,
      mtbfMinutes: 75,
      repairMinutes: 5,
    },
    {
      id: "dryer",
      name: "Сушене",
      rate: 46,
      buffer: 80,
      mtbfMinutes: 180,
      repairMinutes: 6,
    },
    {
      id: "kiln",
      name: "Изпичане",
      rate: 48,
      buffer: 60,
      mtbfMinutes: 240,
      repairMinutes: 8,
    },
    {
      id: "packaging",
      name: "Опаковане",
      rate: 50,
      buffer: 0,
      mtbfMinutes: 150,
      repairMinutes: 3,
    },
  ],
};
/** The most units a minute a station may have. */
export const MAX_RATE = 10000;
export function validateConfig(config: SimConfig) {
  if (
    !Number.isFinite(config.durationMinutes) ||
    config.durationMinutes <= 0 ||
    config.durationMinutes > 1440
  )
    throw Error("Периодът трябва да е между 0 и 1440 минути.");
  if (
    !Number.isFinite(config.scrapRate) ||
    config.scrapRate < 0 ||
    config.scrapRate > 1
  )
    throw Error("Бракът трябва да е между 0 и 100%.");
  if (
    !Number.isSafeInteger(config.seed) ||
    config.seed < 0 ||
    config.seed > 4294967295
  )
    throw Error("Seed трябва да е цяло число между 0 и 4294967295.");
  const event = config.scenarioBreakdown;
  if (event !== undefined && (!event || !config.machines.some(machine => machine.id === event.machineId)
    || !Number.isInteger(event.atSecond) || event.atSecond < 1 || event.atSecond > Math.round(config.durationMinutes * 60)
    || !Number.isFinite(event.repairMinutes) || event.repairMinutes <= 0 || event.repairMinutes > 1440)) {
    throw Error("Невалидна авария в сценария. Проверете машината, момента на отказа и времето за ремонт.");
  }
  if (config.machines.length < 2 || config.machines.length > 20)
    throw Error("Нужни са между 2 и 20 машини.");
  if (new Set(config.machines.map((m) => m.id)).size !== config.machines.length)
    throw Error("Идентификаторите на машините трябва да са уникални.");
  for (const [i, m] of config.machines.entries()) {
    if (
      m.position &&
      (!Number.isInteger(m.position.col) ||
        !Number.isInteger(m.position.row) ||
        m.position.col < 0 ||
        m.position.col > 11 ||
        m.position.row < 0 ||
        m.position.row > 7)
    )
      throw Error("Позицията трябва да е в грида: колона 1–12 и ред 1–8.");
    if (m.transport) {
      const t = m.transport;
      if (
        !Number.isFinite(t.lengthMeters) ||
        t.lengthMeters < 0 ||
        t.lengthMeters > 1000 ||
        !Number.isFinite(t.speedMetersPerMinute) ||
        t.speedMetersPerMinute < 1 ||
        t.speedMetersPerMinute > 600 ||
        (t.distanceMode !== undefined &&
          !["grid", "manual"].includes(t.distanceMode))
      )
        throw Error(
          `Невалидна лента след „${m.name}“. Дължината е 0–1000 м, скоростта 1–600 м/мин.`,
        );
      if (i === config.machines.length - 1 && t.lengthMeters > 0)
        throw Error("Последната машина няма изходна лента.");
    }
    if (
      ![m.rate, m.buffer, m.mtbfMinutes, m.repairMinutes].every(
        Number.isFinite,
      ) ||
      m.rate < 0 ||
      m.rate > MAX_RATE ||
      m.mtbfMinutes < 0 ||
      m.repairMinutes < 0 ||
      m.repairMinutes > 1440 ||
      !Number.isInteger(m.buffer) ||
      m.buffer < (i === config.machines.length - 1 ? 0 : 1) ||
      m.buffer > 100000
    )
      throw Error(
        `Невалидни параметри за ${m.name}. Междинният буфер е поне 1; честота 0 изключва случайните откази.`,
      );
  }
}
export function createSimulation(config: SimConfig): SimState {
  validateConfig(config);
  return {
    ...(config.machines.some((m) => (m.transport?.lengthMeters ?? 0) > 0)
      ? {
          transit: config.machines
            .slice(0, -1)
            .map(() => ({ inFlight: 0, arrivals: {} })),
        }
      : {}),
    seconds: 0,
    introduced: 0,
    good: 0,
    scrap: 0,
    buffers: config.machines.slice(0, -1).map(() => 0),
    machines: config.machines.map(() => ({
      state: "idle",
      credit: 0,
      repairRemaining: 0,
      maintenanceRemaining: 0,
      processed: 0,
      downSeconds: 0,
      failures: 0,
    })),
    rng: config.seed >>> 0,
    qualityRng: (config.seed ^ 0x9e3779b9) >>> 0,
    affectedSeconds: 0,
    history: [{ minute: 0, good: 0, scrap: 0 }],
  };
}
function random(state: SimState, quality = false) {
  const key = quality ? "qualityRng" : "rng";
  state[key] = (Math.imul(1664525, state[key]) + 1013904223) >>> 0;
  return state[key] / 4294967296;
}
export function injectBreakdown(
  state: SimState,
  index: number,
  repairMinutes: number,
): SimState {
  if (
    !state.machines[index] ||
    !Number.isFinite(repairMinutes) ||
    repairMinutes <= 0 ||
    repairMinutes > 1440
  )
    throw Error("Невалиден инцидент.");
  const next = structuredClone(state);
  next.machines[index].repairRemaining = Math.ceil(repairMinutes * 60);
  next.machines[index].state = "breakdown";
  next.machines[index].failures++;
  return next;
}
export function injectMaintenance(
  state: SimState,
  index: number,
  minutes: number,
): SimState {
  if (
    !state.machines[index] ||
    !Number.isFinite(minutes) ||
    minutes <= 0 ||
    minutes > 1440
  )
    throw Error("Невалидна поддръжка.");
  const next = structuredClone(state);
  next.machines[index].maintenanceRemaining = Math.ceil(minutes * 60);
  next.machines[index].state = "maintenance";
  return next;
}
export function advanceSimulation(
  config: SimConfig,
  current: SimState,
  seconds = 1,
  stopOnFailure = false,
): SimState {
  validateConfig(config);
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 86400)
    throw Error("Невалидна времева стъпка.");
  const state = structuredClone(current);
  const limit = Math.round(config.durationMinutes * 60);
  for (let t = 0; t < seconds && state.seconds < limit; t++) {
    let affected = false,
      newFailure = false;
    // Belts run independently of machine stoppages. Release batches at the start of a tick.
    if (state.transit)
      for (let i = 0; i < state.transit.length; i++) {
        const link = state.transit[i],
          arrived = link.arrivals[state.seconds] ?? 0;
        if (arrived) {
          state.buffers[i] += arrived;
          link.inFlight -= arrived;
          delete link.arrivals[state.seconds];
        }
      }

    // Downstream first: a unit moves at most one station per second.
    for (let i = config.machines.length - 1; i >= 0; i--) {
      const cfg = config.machines[i],
        machine = state.machines[i];
      // Fixed draws per station per second keep failure hazards aligned across capacity scenarios.
      const failureDraw = random(state);
      const event = config.scenarioBreakdown;
      if (event?.machineId === cfg.id && event.atSecond === state.seconds + 1) {
        machine.repairRemaining = Math.ceil(event.repairMinutes * 60) - 1;
        machine.failures++;
        machine.downSeconds++;
        machine.state = "breakdown";
        affected = true;
        newFailure = true;
        continue;
      }
      if (machine.maintenanceRemaining > 0) {
        machine.maintenanceRemaining--;
        machine.state = "maintenance";
        machine.downSeconds++;
        affected = true;
        continue;
      }
      if (machine.repairRemaining > 0) {
        machine.repairRemaining--;
        machine.state = "breakdown";
        machine.downSeconds++;
        affected = true;
        continue;
      }
      if (cfg.rate === 0) {
        machine.state = "idle";
        machine.credit = 0;
        continue;
      }
      if (
        cfg.mtbfMinutes > 0 &&
        cfg.repairMinutes > 0 &&
        failureDraw < 1 - Math.exp(-1 / (cfg.mtbfMinutes * 60))
      ) {
        machine.repairRemaining = Math.max(
          0,
          Math.ceil(cfg.repairMinutes * 60) - 1,
        );
        machine.failures++;
        machine.downSeconds++;
        machine.state = "breakdown";
        affected = true;
        newFailure = true;
        continue;
      }
      const available = i === 0 ? Infinity : state.buffers[i - 1];
      const space =
        i === config.machines.length - 1
          ? Infinity
          : cfg.buffer - state.buffers[i] - (state.transit?.[i]?.inFlight ?? 0);
      if (!available) {
        machine.state = "starved";
        machine.credit = 0;
        continue;
      }
      if (!space) {
        machine.state = "blocked";
        machine.credit = 0;
        continue;
      }
      machine.credit += cfg.rate / 60;
      const allowance = Math.floor(machine.credit + 1e-10);
      const moved = Math.min(allowance, available, space);
      machine.credit -= allowance; // No accumulated catch-up after a blocked step.
      if (machine.credit < 0) machine.credit = 0;
      if (i > 0) state.buffers[i - 1] -= moved;
      else state.introduced += moved;
      if (i < config.machines.length - 1) {
        const length = cfg.transport?.lengthMeters ?? 0;
        if (moved && length > 0) {
          state.transit ??= config.machines
            .slice(0, -1)
            .map(() => ({ inFlight: 0, arrivals: {} }));
          const link = state.transit[i],
            arrival =
              state.seconds +
              1 +
              Math.ceil((length / cfg.transport!.speedMetersPerMinute) * 60);
          link.arrivals[arrival] = (link.arrivals[arrival] ?? 0) + moved;
          link.inFlight += moved;
        } else state.buffers[i] += moved;
      } else
        for (let unit = 0; unit < moved; unit++) {
          if (random(state, true) < config.scrapRate) state.scrap++;
          else state.good++;
        }
      machine.processed += moved;
      machine.state =
        i < state.buffers.length &&
        state.buffers[i] + (state.transit?.[i]?.inFlight ?? 0) >=
          cfg.buffer * 0.8
          ? "warning"
          : "running";
    }
    state.seconds++;
    if (affected) state.affectedSeconds++;
    if (state.seconds % 60 === 0 || state.seconds === limit)
      state.history.push({
        minute: state.seconds / 60,
        good: state.good,
        scrap: state.scrap,
      });
    if (stopOnFailure && newFailure) break;
  }
  return state;
}
export function runSimulation(config: SimConfig) {
  return advanceSimulation(
    config,
    createSimulation(config),
    Math.round(config.durationMinutes * 60),
  );
}
export function inTransit(state: SimState) {
  return state.transit?.reduce((sum, link) => sum + link.inFlight, 0) ?? 0;
}
export function workInProgress(state: SimState) {
  return state.buffers.reduce((a, b) => a + b, 0) + inTransit(state);
}
export function conservation(state: SimState) {
  return state.introduced === state.good + state.scrap + workInProgress(state);
}
export interface SearchOptions {
  objective: "output" | "downtime" | "scrap";
  maxRateIncrease: number;
  maxRepairReduction: number;
  minGood: number;
}
export function searchScenarios(base: SimConfig, options: SearchOptions) {
  if (
    ![
      options.maxRateIncrease,
      options.maxRepairReduction,
      options.minGood,
    ].every(Number.isFinite) ||
    options.maxRateIncrease < 0 ||
    options.maxRateIncrease > 1 ||
    options.maxRepairReduction < 0 ||
    options.maxRepairReduction > 1 ||
    options.minGood < 0
  )
    throw Error("Невалидни ограничения за търсене.");
  const baseline = runSimulation(base);
  const candidates = [
    {
      name: "Базов сценарий",
      config: structuredClone(base),
      reason: "Изходна конфигурация.",
    },
  ];
  base.machines.forEach((machine, i) => {
    for (const lever of ["capacity", "repair"] as const) {
      const config = structuredClone(base);
      if (lever === "capacity")
        config.machines[i].rate = Math.min(MAX_RATE, machine.rate * (1 + options.maxRateIncrease));
      else config.machines[i].repairMinutes *= 1 - options.maxRepairReduction;
      candidates.push({
        name: `${machine.name} · ${lever === "capacity" ? "капацитет" : "ремонт"}`,
        config,
        reason:
          lever === "capacity"
            ? `Капацитет +${Math.round(options.maxRateIncrease * 100)}% само за ${machine.name}.`
            : `Време за ремонт −${Math.round(options.maxRepairReduction * 100)}% само за ${machine.name}.`,
      });
    }
  });
  return {
    baseline,
    evaluated: candidates.length,
    ranked: candidates
      .map((c) => ({ ...c, result: runSimulation(c.config) }))
      .filter((c) => c.result.good >= options.minGood)
      .sort((a, b) =>
        options.objective === "downtime"
          ? a.result.affectedSeconds - b.result.affectedSeconds ||
            b.result.good - a.result.good
          : options.objective === "scrap"
            ? a.result.scrap - b.result.scrap || b.result.good - a.result.good
            : b.result.good - a.result.good,
      ),
  };
}
