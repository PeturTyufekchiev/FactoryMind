import type { SimConfig } from './simulation';

/** The demo is written for the three showcase factories only. New companies
 * start from their own data and do not get it. */
const DEMO_FACTORIES = new Set(['heavy-clay', 'lumos-led', 'verde-pack']);

export function hasBreakdownDemo(factoryId: string) {
  return DEMO_FACTORIES.has(factoryId);
}

export const breakdownDemoName = 'Демо: авария на производствената линия';

export function makeBreakdownDemo(baseline: SimConfig): SimConfig {
  const config = structuredClone(baseline);
  const target = config.machines.find(machine => machine.id === 'hacking') ?? config.machines[1];
  return {
    ...config,
    durationMinutes: 10,
    machines: config.machines.map(machine => ({ ...machine, mtbfMinutes: 0 })),
    scenarioBreakdown: { machineId: target.id, atSecond: 60, repairMinutes: 3 },
  };
}

export function demoFailureHypothesis(machineId: string) {
  return machineId === 'hacking'
    ? 'Блокирало изделие в механизма за подреждане може да предизвика защитно спиране и натрупване пред станцията.'
    : 'Задръстване на входа или проблем с датчик може да предизвика защитно спиране на станцията.';
}
