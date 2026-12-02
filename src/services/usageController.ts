// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import type { KeyUsageSnapshot } from '../models/snapshot';
import { BudgetWarningTracker } from './budgetWarningTracker';
import { KeyResolver } from './keyResolution';
import { KeyUsageResult, KeyUsageStatus } from './keyUsageResult';
import type { OpenRouterClient } from './openRouterClient';
import { RefreshGate } from './refreshGate';
import { RefreshPolicy } from './refreshPolicy';
import type { OpenRouterSettings } from './settings';
import { renderStatusBar } from './statusBarPresenter';
import { StatusBarState, type StatusBarViewModel } from './statusBarModel';

/** One complete render of the readout. */
export class UsageView {
  constructor(
    readonly state: StatusBarState,
    readonly snapshot: KeyUsageSnapshot | null,
    readonly statusBar: StatusBarViewModel,
    readonly showBudgetWarning: boolean,
  ) {}
}

/**
 * Owns the current snapshot and orchestrates refreshes: key resolution, the refresh gate,
 * rate-limit backoff and the budget warning.
 */
export class UsageController {
  settings: OpenRouterSettings;
  readonly gate = new RefreshGate();

  private readonly warning = new BudgetWarningTracker();
  private snapshotValue: KeyUsageSnapshot | null = null;
  private state: StatusBarState = StatusBarState.Normal;
  private inFlight = false;

  constructor(
    private readonly client: OpenRouterClient,
    private readonly keyResolver: KeyResolver,
    settings: OpenRouterSettings,
    private readonly clock: () => number = () => Date.now(),
  ) {
    this.settings = settings;
  }

  get snapshot(): KeyUsageSnapshot | null {
    return this.snapshotValue;
  }

  currentView(): UsageView {
    const warningActive = this.warning.isAboveThreshold(
      this.snapshotValue?.percentOfBudget ?? null,
      this.settings.warnPercent,
    );
    const statusBar = renderStatusBar(
      this.snapshotValue,
      this.state,
      this.settings,
      warningActive,
      new Date(this.clock()),
    );
    return new UsageView(this.state, this.snapshotValue, statusBar, false);
  }

  async refresh(manual: boolean, signal?: AbortSignal): Promise<UsageView> {
    const now = this.clock();
    if (!this.gate.canRefresh(now, this.settings.refreshIntervalMs, manual)) {
      return this.currentView();
    }

    if (this.inFlight) {
      return this.currentView();
    }

    this.inFlight = true;
    try {
      const key = await this.keyResolver.resolve();
      if (!key.isConfigured) {
        this.snapshotValue = null;
        this.state = StatusBarState.NotConfigured;
        this.gate.recordAttempt(now);
        return this.currentView();
      }

      this.gate.recordAttempt(now);
      const result = await this.client.getKeyUsage(key.key, signal);
      return this.apply(result, now);
    } finally {
      this.inFlight = false;
    }
  }

  private apply(result: KeyUsageResult, now: number): UsageView {
    switch (result.status) {
      case KeyUsageStatus.Success:
        if (result.snapshot !== null) {
          this.snapshotValue = result.snapshot;
          this.state = StatusBarState.Normal;
        }
        break;

      case KeyUsageStatus.NotConfigured:
        this.snapshotValue = null;
        this.state = StatusBarState.NotConfigured;
        break;

      case KeyUsageStatus.KeyRejected:
        this.state = StatusBarState.KeyRejected;
        this.gate.recordRejected(now);
        break;

      case KeyUsageStatus.RateLimited:
        this.gate.defer(now, RefreshPolicy.backoff(result.retryAfterMs, this.settings.refreshIntervalMs));
        if (this.snapshotValue !== null) {
          this.snapshotValue = this.snapshotValue.asStale(result.error ?? 'rate limited');
        }
        break;

      default:
        if (this.snapshotValue !== null) {
          this.snapshotValue = this.snapshotValue.asStale(result.error ?? 'refresh failed');
        }
        break;
    }

    const warningActive = this.warning.isAboveThreshold(
      this.snapshotValue?.percentOfBudget ?? null,
      this.settings.warnPercent,
    );
    const showBudgetWarning =
      this.state === StatusBarState.Normal &&
      this.snapshotValue !== null &&
      !this.snapshotValue.isStale &&
      this.warning.shouldWarn(this.snapshotValue.percentOfBudget, this.settings.warnPercent);

    const statusBar = renderStatusBar(
      this.snapshotValue,
      this.state,
      this.settings,
      warningActive,
      new Date(now),
    );
    return new UsageView(this.state, this.snapshotValue, statusBar, showBudgetWarning);
  }
}
