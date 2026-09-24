import { describe, expect, it } from 'vitest';
import { createSeededRandom } from '../../../simulator/traffic/seeded-random/seeded-random.js';

describe('seeded random', () => {
  it('is deterministic and resettable', () => {
    const random = createSeededRandom('repeatable');
    const first = Array.from({ length: 5 }, () => random.next());
    random.reset();
    expect(Array.from({ length: 5 }, () => random.next())).toEqual(first);
  });
});

