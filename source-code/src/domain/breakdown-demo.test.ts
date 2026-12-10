import { describe, expect, it } from 'vitest';
import { makeBreakdownDemo } from './breakdown-demo';
import { advanceSimulation, conservation, createSimulation, defaultConfig, runSimulation } from './simulation';

it('pauses exactly at the scheduled failure and resumes the same run without replaying it', () => {
  const config = makeBreakdownDemo(defaultConfig);
  const target = config.machines.findIndex(machine => machine.id === 'hacking');
  const before = advanceSimulation(config, createSimulation(config), 59, true);
  expect(before.machines[target].failures).toBe(0);
  const paused = advanceSimulation(config, before, 300, true);
  expect(paused.seconds).toBe(60);
  expect(paused.machines[target]).toMatchObject({ state: 'breakdown', failures: 1, repairRemaining: 179 });
  const result = advanceSimulation(config, paused, 540, true);
  expect(result).toEqual(runSimulation(config));
  expect(result.machines[target].failures).toBe(1);
  expect(result.machines[target].downSeconds).toBe(180);
  expect(conservation(result)).toBe(true);
});

describe('which factories offer the demo', () => {
  it('only the three showcase factories', async () => {
    const { hasBreakdownDemo } = await import('./breakdown-demo');
    const { builtinFactories } = await import('./factories');
    expect(builtinFactories.every(f => hasBreakdownDemo(f.id))).toBe(true);
    expect(hasBreakdownDemo('my-new-company')).toBe(false);
  });
});
