// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** How the status bar readout should be coloured. */
export enum StatusBarAccent {
  /** Use the theme's normal status bar text colour. */
  Inherit = 'inherit',
  Warning = 'warning',
  Error = 'error',
}

/** High-level state of the readout, independent of any snapshot. */
export enum StatusBarState {
  Normal = 'normal',
  NotConfigured = 'notConfigured',
  KeyRejected = 'keyRejected',
}

/** Fill level and period-elapsed marker for the thin budget bar. */
export class StatusBarProgress {
  constructor(
    readonly fillFraction: number,
    readonly elapsedFraction: number | null,
    readonly accent: StatusBarAccent,
  ) {}
}

/** Everything the status bar needs to draw one frame. */
export class StatusBarViewModel {
  constructor(
    readonly text: string,
    readonly accent: StatusBarAccent,
    readonly tooltip: string,
    readonly progress: StatusBarProgress | null = null,
  ) {}
}
