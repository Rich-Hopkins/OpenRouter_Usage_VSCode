// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { ProgressBarLayout } from '../src/services/progressBarLayout';
import { FeedbackTiming } from '../src/services/feedbackTiming';

describe('ProgressBarLayout.fillWidth', () => {
  it('is zero for a non-positive width', () => {
    expect(ProgressBarLayout.fillWidth(0, 0.5)).toBe(0);
    expect(ProgressBarLayout.fillWidth(-10, 0.5)).toBe(0);
  });

  it('scales with the fraction', () => {
    expect(ProgressBarLayout.fillWidth(200, 0.25)).toBe(50);
  });

  it('clamps the fraction to 0..1', () => {
    expect(ProgressBarLayout.fillWidth(200, -1)).toBe(0);
    expect(ProgressBarLayout.fillWidth(200, 5)).toBe(200);
  });

  it('rounds half away from zero', () => {
    expect(ProgressBarLayout.fillWidth(5, 0.5)).toBe(3);
  });
});

describe('ProgressBarLayout.tickOffset', () => {
  it('is null when the elapsed fraction is unknown', () => {
    expect(ProgressBarLayout.tickOffset(200, null, 1)).toBeNull();
  });

  it('is null for a non-positive width', () => {
    expect(ProgressBarLayout.tickOffset(0, 0.5, 1)).toBeNull();
  });

  it('places the tick proportionally', () => {
    expect(ProgressBarLayout.tickOffset(200, 0.5, 1)).toBe(100);
  });

  it('keeps the tick fully inside the track at the end', () => {
    expect(ProgressBarLayout.tickOffset(200, 1, 1)).toBe(199);
  });

  it('clamps to the start', () => {
    expect(ProgressBarLayout.tickOffset(200, -1, 1)).toBe(0);
  });
});

describe('FeedbackTiming', () => {
  it('has the documented minimums', () => {
    expect(FeedbackTiming.spinnerMinimumMs).toBe(700);
    expect(FeedbackTiming.copiedMessageMs).toBe(1600);
  });

  it('is a no-op for a non-positive minimum', () => {
    expect(FeedbackTiming.remaining(0, 1000, 0)).toBe(0);
    expect(FeedbackTiming.remaining(0, 1000, -5)).toBe(0);
  });

  it('returns the full minimum when no time has passed', () => {
    expect(FeedbackTiming.remaining(1000, 1000, 700)).toBe(700);
  });

  it('treats a backwards clock as no time having passed', () => {
    expect(FeedbackTiming.remaining(1000, 500, 700)).toBe(700);
  });

  it('returns the remainder of the minimum', () => {
    expect(FeedbackTiming.remaining(0, 200, 700)).toBe(500);
  });

  it('returns zero once the minimum has elapsed', () => {
    expect(FeedbackTiming.remaining(0, 900, 700)).toBe(0);
  });
});
