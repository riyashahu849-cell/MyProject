import { describe, expect, it } from 'vitest';
import { curveDefinitions } from '../../../frontend/src/charts/algorithm-curve-chart/algorithm-curve-chart.js';
import { icon, iconNames } from '../../../frontend/src/components/icon/icon.js';

describe('UI icons and algorithm teaching curves', () => {
  it('keeps the shared icon set local, decorative, and complete', () => {
    expect(iconNames).toContain('play');
    expect(iconNames).toContain('pause');
    expect(iconNames).toContain('about');
    for (const name of iconNames) expect(icon(name)).toMatch(/^<svg[^>]+aria-hidden="true"[^>]*>/);
    expect(() => icon('missing')).toThrow(/Unknown UI icon/);
  });

  it('defines a readable three-line teaching curve for every algorithm', () => {
    expect(Object.keys(curveDefinitions)).toEqual([
      'round-robin', 'weighted-round-robin', 'least-connections', 'least-response-time', 'ip-hash', 'random',
    ]);
    for (const definition of Object.values(curveDefinitions)) {
      expect(definition.datasets).toHaveLength(3);
      expect(definition.reading.length).toBeGreaterThan(40);
      for (const dataset of definition.datasets) expect(dataset.data).toHaveLength(definition.labels.length);
    }
  });
});
