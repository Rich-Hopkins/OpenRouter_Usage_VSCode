// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { OpenRouterSettings } from '../src/services/settings';
import { StatusBarMetric } from '../src/models/metric';

describe('OpenRouterSettings defaults', () => {
  it('matches the documented defaults', () => {
    const settings = new OpenRouterSettings();

    expect(settings.useEnvironmentVariable).toBe(true);
    expect(settings.showInStatusBar).toBe(true);
    expect(settings.metric).toBe(StatusBarMetric.Remaining);
    expect(settings.showSpentOfLimit).toBe(false);
    expect(settings.decimalPlaces).toBe(4);
    expect(settings.warnPercent).toBe(80);
    expect(settings.showFreeModelCounter).toBe(true);
    expect(settings.refreshSeconds).toBe(300);
    expect(settings.pauseWhenInactive).toBe(true);
  });
});

describe('OpenRouterSettings clamping', () => {
  it('clamps decimal places to 2..4', () => {
    const settings = new OpenRouterSettings();

    settings.decimalPlaces = 1;
    expect(settings.decimalPlaces).toBe(2);

    settings.decimalPlaces = 9;
    expect(settings.decimalPlaces).toBe(4);
  });

  it('clamps the warn percent to 50..99', () => {
    const settings = new OpenRouterSettings();

    settings.warnPercent = 10;
    expect(settings.warnPercent).toBe(50);

    settings.warnPercent = 100;
    expect(settings.warnPercent).toBe(99);
  });

  it('clamps the refresh interval to 300..3600', () => {
    const settings = new OpenRouterSettings();

    settings.refreshSeconds = 5;
    expect(settings.refreshSeconds).toBe(300);

    settings.refreshSeconds = 99999;
    expect(settings.refreshSeconds).toBe(3600);
  });

  it('falls back to the default for a non-numeric value', () => {
    const settings = new OpenRouterSettings();

    settings.decimalPlaces = Number.NaN;
    expect(settings.decimalPlaces).toBe(4);
  });
});

describe('OpenRouterSettings.shouldPoll', () => {
  it('is false when the readout is hidden', () => {
    const settings = new OpenRouterSettings();
    settings.showInStatusBar = false;

    expect(settings.shouldPoll(true)).toBe(false);
  });

  it('polls while active', () => {
    expect(new OpenRouterSettings().shouldPoll(true)).toBe(true);
  });

  it('pauses while inactive when configured to', () => {
    expect(new OpenRouterSettings().shouldPoll(false)).toBe(false);
  });

  it('keeps polling while inactive when the pause is off', () => {
    const settings = new OpenRouterSettings();
    settings.pauseWhenInactive = false;

    expect(settings.shouldPoll(false)).toBe(true);
  });
});

describe('OpenRouterSettings.statusBarShows', () => {
  it('describes the metric', () => {
    const settings = new OpenRouterSettings();
    settings.metric = StatusBarMetric.PercentOfBudget;

    expect(settings.statusBarShows).toBe('percent of budget used');
  });

  it('describes spent / remaining', () => {
    const settings = new OpenRouterSettings();
    settings.metric = StatusBarMetric.SpentOfRemaining;

    expect(settings.statusBarShows).toBe('spent / remaining');
  });

  it('describes the spent / limit override', () => {
    const settings = new OpenRouterSettings();
    settings.showSpentOfLimit = true;

    expect(settings.statusBarShows).toBe('spent / limit');
  });
});

describe('OpenRouterSettings.fromRaw', () => {
  it('returns defaults for an empty object', () => {
    const settings = OpenRouterSettings.fromRaw({});

    expect(settings.metric).toBe(StatusBarMetric.Remaining);
    expect(settings.refreshSeconds).toBe(300);
  });

  it('returns defaults for undefined', () => {
    expect(OpenRouterSettings.fromRaw(undefined).decimalPlaces).toBe(4);
  });

  it('reads and clamps raw values', () => {
    const settings = OpenRouterSettings.fromRaw({
      metric: 'percent',
      decimalPlaces: 99,
      warnPercent: 1,
      refreshIntervalSeconds: 10,
      showInStatusBar: false,
    });

    expect(settings.metric).toBe(StatusBarMetric.PercentOfBudget);
    expect(settings.decimalPlaces).toBe(4);
    expect(settings.warnPercent).toBe(50);
    expect(settings.refreshSeconds).toBe(300);
    expect(settings.showInStatusBar).toBe(false);
  });

  it('reads the spent / remaining metric', () => {
    expect(OpenRouterSettings.fromRaw({ metric: 'spent-remaining' }).metric).toBe(
      StatusBarMetric.SpentOfRemaining,
    );
  });

  it('ignores an unknown metric', () => {
    expect(OpenRouterSettings.fromRaw({ metric: 'bogus' }).metric).toBe(StatusBarMetric.Remaining);
  });
});

describe('OpenRouterSettings.copy', () => {
  it('produces an independent copy', () => {
    const settings = new OpenRouterSettings();
    settings.metric = StatusBarMetric.Limit;
    settings.warnPercent = 60;

    const copy = settings.copy();
    copy.metric = StatusBarMetric.TodaySpent;

    expect(settings.metric).toBe(StatusBarMetric.Limit);
    expect(copy.warnPercent).toBe(60);
  });
});
