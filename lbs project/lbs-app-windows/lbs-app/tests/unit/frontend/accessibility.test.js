import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { healthBadge } from '../../../frontend/src/components/health-badge/health-badge.js';

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe('frontend accessibility invariants', () => {
  it('keeps instructional text and state colors above WCAG AA normal-text contrast', async () => {
    const css = await readFile(new URL('../../../frontend/src/styles/tokens.css', import.meta.url), 'utf8');
    const colors = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((match) => [match[1], match[2]]));
    for (const token of ['ink', 'muted', 'signal', 'healthy', 'warning', 'danger']) {
      expect(contrast(colors[token], colors.paper), `${token} on paper`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('renders every health state as visible text, not color alone', () => {
    for (const state of ['healthy', 'suspected', 'unhealthy', 'recovering', 'manually-disabled']) {
      expect(healthBadge(state)).toContain(`>${state}</span>`);
    }
  });
});
