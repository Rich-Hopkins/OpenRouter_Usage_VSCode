// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { StatusBarMetric, parseMetric } from '../models/metric';

/** User-configurable behaviour, mirroring the settings page. */
export class OpenRouterSettings {
  useEnvironmentVariable = true;
  showInStatusBar = true;
  metric: StatusBarMetric = StatusBarMetric.Remaining;
  showSpentOfLimit = false;
  showFreeModelCounter = true;
  pauseWhenInactive = true;
  presentation: 'popup' | 'panel' = 'popup';

  private _decimalPlaces = 4;
  private _warnPercent = 80;
  private _refreshSeconds = 300;

  get decimalPlaces(): number {
    return this._decimalPlaces;
  }

  set decimalPlaces(value: number) {
    this._decimalPlaces = clampInt(value, 2, 4, 4);
  }

  get warnPercent(): number {
    return this._warnPercent;
  }

  set warnPercent(value: number) {
    this._warnPercent = clampInt(value, 50, 99, 80);
  }

  get refreshSeconds(): number {
    return this._refreshSeconds;
  }

  set refreshSeconds(value: number) {
    this._refreshSeconds = clampInt(value, 300, 3600, 300);
  }

  get refreshIntervalMs(): number {
    return this._refreshSeconds * 1000;
  }

  /** Human-readable description of what the status bar will show. */
  get statusBarShows(): string {
    return this.showSpentOfLimit ? 'spent / limit' : describeMetric(this.metric);
  }

  /** Whether the background timer should poll right now. */
  shouldPoll(isActive: boolean): boolean {
    if (!this.showInStatusBar) {
      return false;
    }

    return isActive || !this.pauseWhenInactive;
  }

  copy(): OpenRouterSettings {
    const copy = new OpenRouterSettings();
    copy.useEnvironmentVariable = this.useEnvironmentVariable;
    copy.showInStatusBar = this.showInStatusBar;
    copy.metric = this.metric;
    copy.showSpentOfLimit = this.showSpentOfLimit;
    copy.showFreeModelCounter = this.showFreeModelCounter;
    copy.pauseWhenInactive = this.pauseWhenInactive;
    copy.presentation = this.presentation;
    copy.decimalPlaces = this._decimalPlaces;
    copy.warnPercent = this._warnPercent;
    copy.refreshSeconds = this._refreshSeconds;
    return copy;
  }

  /** Builds settings from a raw configuration object, falling back to defaults per field. */
  static fromRaw(raw: Record<string, unknown> | undefined): OpenRouterSettings {
    const settings = new OpenRouterSettings();
    if (!raw) {
      return settings;
    }

    settings.useEnvironmentVariable = bool(raw.useEnvironmentVariable, true);
    settings.showInStatusBar = bool(raw.showInStatusBar, true);
    settings.metric = parseMetric(raw.metric);
    settings.showSpentOfLimit = bool(raw.showSpentOfLimit, false);
    settings.showFreeModelCounter = bool(raw.showFreeModelCounter, true);
    settings.pauseWhenInactive = bool(raw.pauseWhenInactive, true);
    settings.presentation = raw.presentation === 'panel' ? 'panel' : 'popup';
    settings.decimalPlaces = number(raw.decimalPlaces, 4);
    settings.warnPercent = number(raw.warnPercent, 80);
    settings.refreshSeconds = number(raw.refreshIntervalSeconds, 300);
    return settings;
  }
}

function describeMetric(metric: StatusBarMetric): string {
  switch (metric) {
    case StatusBarMetric.TodaySpent:
      return "today's spend";
    case StatusBarMetric.WeekSpent:
      return "this week's spend";
    case StatusBarMetric.MonthSpent:
      return "this month's spend";
    case StatusBarMetric.Remaining:
      return 'remaining budget';
    case StatusBarMetric.Limit:
      return 'budget limit';
    case StatusBarMetric.PercentOfBudget:
      return 'percent of budget used';
    case StatusBarMetric.SpentOfRemaining:
      return 'spent / remaining';
    default:
      throw new RangeError('Unknown metric: ' + String(metric));
  }
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function number(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
