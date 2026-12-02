// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** Warns once each time spend crosses the configured percentage of budget. */
export class BudgetWarningTracker {
  private warnedAtThreshold: number | null = null;

  isAboveThreshold(percentOfBudget: number | null, warnPercent: number): boolean {
    return percentOfBudget !== null && percentOfBudget >= warnPercent;
  }

  /**
   * True the first time the budget is seen above the threshold, and again only after it has
   * dropped back below.
   */
  shouldWarn(percentOfBudget: number | null, warnPercent: number): boolean {
    if (!this.isAboveThreshold(percentOfBudget, warnPercent)) {
      this.warnedAtThreshold = null;
      return false;
    }

    if (this.warnedAtThreshold === warnPercent) {
      return false;
    }

    this.warnedAtThreshold = warnPercent;
    return true;
  }
}
