// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { KeyUsageSnapshot, formatMoney, formatTimestamp } from '../models/snapshot';
import type { OpenRouterSettings } from '../services/settings';
import { StatusBarAccent, StatusBarState } from '../services/statusBarModel';
import type { UsageView } from '../services/usageController';

/** Plain, structured-clone-safe shape handed to the webview. */
export interface PanelModel {
  state: StatusBarState;
  hasSnapshot: boolean;
  label: string;
  resets: string;
  expires: string;
  limit: string;
  spent: string;
  remaining: string;
  periods: string;
  lifetime: string;
  byok: string;
  showByok: boolean;
  free: string;
  showFree: boolean;
  showProgress: boolean;
  fillPercent: number;
  tickPercent: number | null;
  accent: StatusBarAccent;
  budget: string;
  showBudget: boolean;
  status: string;
  showStatus: boolean;
  notConfigured: boolean;
}

export function toPanelModel(view: UsageView, settings: OpenRouterSettings): PanelModel {
  const snapshot = view.snapshot;
  const decimals = settings.decimalPlaces;

  if (snapshot === null) {
    return {
      state: view.state,
      hasSnapshot: false,
      label: '',
      resets: '',
      expires: '',
      limit: 'none (uncapped)',
      spent: '—',
      remaining: '—',
      periods: '—',
      lifetime: '—',
      byok: '',
      showByok: false,
      free: '',
      showFree: false,
      showProgress: false,
      fillPercent: 0,
      tickPercent: null,
      accent: StatusBarAccent.Inherit,
      budget: '',
      showBudget: false,
      status:
        view.state === StatusBarState.KeyRejected
          ? 'OpenRouter rejected the API key. Set a new key to continue.'
          : 'No OpenRouter API key configured. Use Settings to add one.',
      showStatus: true,
      notConfigured: true,
    };
  }

  const percent = snapshot.percentOfBudget;
  const showByok = snapshot.byokUsage > 0;
  const showFree = settings.showFreeModelCounter && (snapshot.isFreeTier || snapshot.freeModelUsed > 0);
  const showBudget = view.showBudgetWarning && percent !== null;

  return {
    state: view.state,
    hasSnapshot: true,
    label: snapshot.label ?? '',
    resets: snapshot.resetsAt !== null ? 'Resets ' + formatTimestamp(snapshot.resetsAt) : '',
    expires:
      snapshot.expiresAt !== null ? 'Expires ' + formatTimestamp(snapshot.expiresAt) : '',
    limit: snapshot.isUncapped
      ? 'none (uncapped)'
      : '$' +
        formatMoney(snapshot.limit as number, decimals) +
        ' / ' +
        (snapshot.limitReset ?? 'period'),
    spent: '$' + formatMoney(snapshot.spentThisPeriod, decimals),
    remaining:
      snapshot.remaining !== null
        ? '$' + formatMoney(snapshot.remaining, decimals)
        : '—',
    periods:
      '$' +
      formatMoney(snapshot.todaySpent, decimals) +
      ' / $' +
      formatMoney(snapshot.weekSpent, decimals) +
      ' / $' +
      formatMoney(snapshot.monthSpent, decimals),
    lifetime: '$' + formatMoney(snapshot.lifetimeSpent, decimals),
    byok: '$' + formatMoney(snapshot.byokUsage, decimals),
    showByok,
    free: snapshot.freeModelUsed + ' / ' + snapshot.freeModelLimit + ' today',
    showFree,
    showProgress: percent !== null,
    fillPercent: percent === null ? 0 : Math.max(0, Math.min(100, percent)),
    tickPercent: tickPercent(snapshot),
    accent: view.statusBar.accent,
    budget:
      showBudget && percent !== null
        ? 'Budget ' +
          percent.toFixed(0) +
          '% used ($' +
          snapshot.spentThisPeriod.toFixed(2) +
          ' of $' +
          (snapshot.limit as number).toFixed(2) +
          ').'
        : '',
    showBudget,
    status:
      snapshot.isStale && snapshot.staleReason !== null
        ? 'Showing the last known value — ' + snapshot.staleReason
        : '',
    showStatus: snapshot.isStale && snapshot.staleReason !== null,
    notConfigured: false,
  };
}

function tickPercent(snapshot: KeyUsageSnapshot): number | null {
  const elapsed = snapshot.periodElapsedFraction(new Date());
  return elapsed === null ? null : Math.max(0, Math.min(100, elapsed * 100));
}
