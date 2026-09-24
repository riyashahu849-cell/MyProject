import { describe, expect, it } from 'vitest';
import { createSimulationClock } from '../../../simulator/engine/simulation-clock/simulation-clock.js';

describe('simulation clock', () => {
  it('orders time, priority, then insertion deterministically', () => {
    const clock = createSimulationClock();
    clock.schedule(100, 'last-at-time', {}, 10);
    clock.schedule(50, 'first', {}, 10);
    clock.schedule(100, 'priority', {}, 0);
    expect([clock.next().type, clock.next().type, clock.next().type]).toEqual(['first', 'priority', 'last-at-time']);
  });
});

