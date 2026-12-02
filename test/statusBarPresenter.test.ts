// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { KeyUsageSnapshot } from '../src/models/snapshot';
import { StatusBarMetric } from '../src/models/metric';
import { OpenRouterSettings } from '../src/services/settings';
import { renderStatusBar, ERROR_COLOR, WARNING_COLOR } from '../src/services/statusBarPresenter';
import { StatusBarAccent, StatusBarState } from '../src/services/statusBarModel';

const FETCHED = new Date('2026-03-04T05:06:07.000Z');

function capped(spent: number, limit: number, resetInterval = 'weekly'): KeyUsageSnapshot {
  return KeyUsageSnapshot.fromDto(
    {
      label: 'k',
      usage_weekly: spent,
      effective_budget: {
        limit_usd: limit,
        spend_usd: spent,
        remaining_usd: limit - spent,
        reset_interval: resetInterval,
        resets_at: '2026-03-09T00:00:00.000Z',
      },
    },
    FETCHED,
  );
}

function settings(overrides: Partial<OpenRouterSettings> = {}): OpenRouterSettings {
  const value = new OpenRouterSettings();
  Object.assign(value, overrides);
  return value;
}

describe('renderStatusBar states', () => {
  it('shows not configured', () => {
    const view = renderStatusBar(null, StatusBarState.NotConfigured, settings(), false);

    expect(view.text).toBe('OR Usage — not configured');
    expect(view.accent).toBe(StatusBarAccent.Inherit);
  });

  it('shows key rejected with the error accent', () => {
    const view = renderStatusBar(null, StatusBarState.KeyRejected, settings(), false);

    expect(view.text).toBe('OR Usage key rejected');
    expect(view.accent).toBe(StatusBarAccent.Error);
  });

  it('shows no data before the first fetch', () => {
    const view = renderStatusBar(null, StatusBarState.Normal, settings(), false);

    expect(view.text).toBe('OR Usage — no data');
    expect(view.accent).toBe(StatusBarAccent.Inherit);
  });
});

describe('renderStatusBar metric text', () => {
  it('renders the configured metric', () => {
    const snapshot = capped(5, 20);

    expect(renderStatusBar(snapshot, StatusBarState.Normal, settings({ metric: StatusBarMetric.Remaining }), false).text)
      .toBe('OR Usage Remaining $15.00');
  });

  it('marks a stale snapshot with a tilde prefix', () => {
    const stale = capped(5, 20).asStale('network down');
    const view = renderStatusBar(stale, StatusBarState.Normal, settings(), false);

    expect(view.text).toBe('OR Usage ~Remaining $15.00');
  });

  it('never shows the warning accent on a stale snapshot', () => {
    const stale = capped(19, 20).asStale('network down');
    const view = renderStatusBar(stale, StatusBarState.Normal, settings(), true);

    expect(view.accent).toBe(StatusBarAccent.Inherit);
  });

  it('shows the warning accent when the warning is active', () => {
    const view = renderStatusBar(capped(19, 20), StatusBarState.Normal, settings(), true);

    expect(view.accent).toBe(StatusBarAccent.Warning);
  });
});

describe('renderStatusBar progress', () => {
  it('is null for an uncapped key', () => {
    const snapshot = KeyUsageSnapshot.fromDto({ usage_weekly: 1 }, FETCHED);

    expect(renderStatusBar(snapshot, StatusBarState.Normal, settings(), false).progress).toBeNull();
  });

  it('reports the fill fraction', () => {
    const view = renderStatusBar(capped(5, 20), StatusBarState.Normal, settings(), false);

    expect(view.progress?.fillFraction).toBeCloseTo(0.25, 10);
  });

  it('clamps the fill fraction to 1', () => {
    const view = renderStatusBar(capped(30, 20), StatusBarState.Normal, settings(), false);

    expect(view.progress?.fillFraction).toBe(1);
  });

  it('carries the elapsed fraction and the accent', () => {
    const view = renderStatusBar(
      capped(5, 20),
      StatusBarState.Normal,
      settings(),
      true,
      new Date('2026-03-06T00:00:00.000Z'),
    );

    // Weekly period ending 2026-03-09 starts 2026-03-02; 2026-03-06 is 4 of 7 days in.
    expect(view.progress?.elapsedFraction).toBeCloseTo(4 / 7, 6);
    expect(view.progress?.accent).toBe(StatusBarAccent.Warning);
  });
});

describe('accent colours', () => {
  it('are the documented values', () => {
    expect(ERROR_COLOR).toBe('#E05252');
    expect(WARNING_COLOR).toBe('#E8A33D');
  });
});
