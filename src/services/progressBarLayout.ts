// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** Pixel maths for the thin budget progress bar. */
export const ProgressBarLayout = {
  fillWidth(availableWidth: number, fillFraction: number): number {
    if (availableWidth <= 0) {
      return 0;
    }

    const clamped = Math.max(0, Math.min(1, fillFraction));
    return Math.round(availableWidth * clamped);
  },

  /**
   * Left offset for the "period elapsed" tick, or null when the period is unknown. The tick is
   * kept fully inside the track.
   */
  tickOffset(availableWidth: number, elapsedFraction: number | null, tickWidth: number): number | null {
    if (elapsedFraction === null || availableWidth <= 0) {
      return null;
    }

    const clamped = Math.max(0, Math.min(1, elapsedFraction));
    const offset = Math.round(availableWidth * clamped);
    return Math.max(0, Math.min(availableWidth - tickWidth, offset));
  },
};
