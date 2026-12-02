// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** When a background refresh is allowed to happen. */
export const RefreshPolicy = {
  /** A refresh never happens more often than this. */
  minimumIntervalMs: 300_000,

  maximumIntervalMs: 3_600_000,

  /** How long to stop polling after the key is rejected. */
  rejectedPauseMs: 300_000,

  /** Floor for the backoff applied after a rate limit with no Retry-After header. */
  minimumBackoffMs: 60_000,

  clampInterval(seconds: number): number {
    const clamped = Math.min(3600, Math.max(300, Math.trunc(seconds)));
    return clamped * 1000;
  },

  isDue(now: number, lastAttempt: number | null, intervalMs: number): boolean {
    return lastAttempt === null || now - lastAttempt >= intervalMs;
  },

  /**
   * How long to wait before retrying after a rate limit. Honours the server's Retry-After when
   * present, otherwise backs off to half the poll interval with a floor.
   */
  backoff(retryAfterMs: number | null, intervalMs: number): number {
    if (retryAfterMs !== null) {
      return retryAfterMs < 0 ? 0 : retryAfterMs;
    }

    const half = Math.floor(intervalMs / 2);
    return half < this.minimumBackoffMs ? this.minimumBackoffMs : half;
  },
};
