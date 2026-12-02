// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** Which value the status bar readout shows. */
export enum StatusBarMetric {
  TodaySpent = 'today',
  WeekSpent = 'week',
  MonthSpent = 'month',
  Remaining = 'remaining',
  Limit = 'limit',
  PercentOfBudget = 'percent',
  SpentOfRemaining = 'spent-remaining',
}

export const METRIC_CHOICES: readonly StatusBarMetric[] = [
  StatusBarMetric.TodaySpent,
  StatusBarMetric.WeekSpent,
  StatusBarMetric.MonthSpent,
  StatusBarMetric.Remaining,
  StatusBarMetric.Limit,
  StatusBarMetric.PercentOfBudget,
  StatusBarMetric.SpentOfRemaining,
];

export function parseMetric(value: unknown): StatusBarMetric {
  return METRIC_CHOICES.includes(value as StatusBarMetric)
    ? (value as StatusBarMetric)
    : StatusBarMetric.Remaining;
}
