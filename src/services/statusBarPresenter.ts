// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import type { KeyUsageSnapshot } from '../models/snapshot';
import type { OpenRouterSettings } from './settings';
import {
  StatusBarAccent,
  StatusBarProgress,
  StatusBarState,
  StatusBarViewModel,
} from './statusBarModel';

export const ERROR_COLOR = '#E05252';

export const WARNING_COLOR = '#E8A33D';

const PREFIX = 'OR Usage ';

/** Turns controller state into the text, colour and progress the status bar shows. */
export function renderStatusBar(
  snapshot: KeyUsageSnapshot | null,
  state: StatusBarState,
  settings: OpenRouterSettings,
  warningActive: boolean,
  now: Date = new Date(),
): StatusBarViewModel {
  if (state === StatusBarState.NotConfigured) {
    return new StatusBarViewModel(
      'OR Usage — not configured',
      StatusBarAccent.Inherit,
      'No OpenRouter API key configured. Run "OpenRouter Key Usage: Set API Key" to add one.',
    );
  }

  if (state === StatusBarState.KeyRejected) {
    return new StatusBarViewModel(
      'OR Usage key rejected',
      StatusBarAccent.Error,
      'OpenRouter rejected the API key. Click to retry, or set a new key.',
    );
  }

  if (snapshot === null) {
    return new StatusBarViewModel(
      'OR Usage — no data',
      StatusBarAccent.Inherit,
      'No usage data yet. Click to refresh.',
    );
  }

  let text = snapshot.statusBarText(settings.metric, settings.showSpentOfLimit, settings.decimalPlaces);
  if (snapshot.isStale) {
    text = 'OR Usage ~' + text.slice(PREFIX.length);
  }

  const accent =
    !snapshot.isStale && warningActive ? StatusBarAccent.Warning : StatusBarAccent.Inherit;

  return new StatusBarViewModel(
    text,
    accent,
    snapshot.tooltip(),
    buildProgress(snapshot, accent, now),
  );
}

function buildProgress(
  snapshot: KeyUsageSnapshot,
  accent: StatusBarAccent,
  now: Date,
): StatusBarProgress | null {
  const percent = snapshot.percentOfBudget;
  if (percent === null) {
    return null;
  }

  const fill = Math.max(0, Math.min(1, percent / 100));
  return new StatusBarProgress(fill, snapshot.periodElapsedFraction(now), accent);
}
