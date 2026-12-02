// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** Timings that make click feedback visible even when the work finishes instantly. */
export const FeedbackTiming = {
  /** How long the refresh spinner stays up at minimum. */
  spinnerMinimumMs: 700,

  /** How long the "Copied" confirmation stays up. */
  copiedMessageMs: 1600,

  /**
   * How much longer a piece of feedback must remain visible so that it has been shown for at
   * least `minimumMs`.
   */
  remaining(startedAt: number, now: number, minimumMs: number): number {
    if (minimumMs <= 0) {
      return 0;
    }

    const elapsed = now - startedAt;
    if (elapsed <= 0) {
      return minimumMs;
    }

    const remaining = minimumMs - elapsed;
    return remaining > 0 ? remaining : 0;
  },
};
