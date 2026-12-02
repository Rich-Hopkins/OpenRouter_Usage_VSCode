// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { RefreshPolicy } from './refreshPolicy';

/**
 * Decides whether a refresh may run now, remembering the last attempt and any server-imposed
 * pause.
 */
export class RefreshGate {
  private lastAttemptAt: number | null = null;
  private deferredUntil: number | null = null;
  private rejectedUntil: number | null = null;

  get lastAttempt(): number | null {
    return this.lastAttemptAt;
  }

  /**
   * A user-initiated refresh bypasses the interval floor and the post-rejection pause, but never
   * a server-imposed rate-limit deferral.
   */
  canRefresh(now: number, intervalMs: number, manual: boolean): boolean {
    if (this.deferredUntil !== null && now < this.deferredUntil) {
      return false;
    }

    if (!manual && this.rejectedUntil !== null && now < this.rejectedUntil) {
      return false;
    }

    return manual || RefreshPolicy.isDue(now, this.lastAttemptAt, intervalMs);
  }

  recordAttempt(now: number): void {
    this.lastAttemptAt = now;
    this.deferredUntil = null;
    this.rejectedUntil = null;
  }

  defer(now: number, delayMs: number): void {
    this.deferredUntil = now + delayMs;
  }

  recordRejected(now: number): void {
    this.rejectedUntil = now + RefreshPolicy.rejectedPauseMs;
  }
}
