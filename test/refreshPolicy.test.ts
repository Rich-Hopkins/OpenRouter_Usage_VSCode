// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { RefreshPolicy } from '../src/services/refreshPolicy';
import { RefreshGate } from '../src/services/refreshGate';

const MINUTE = 60_000;

describe('RefreshPolicy constants', () => {
  it('match the specification', () => {
    expect(RefreshPolicy.minimumIntervalMs).toBe(300_000);
    expect(RefreshPolicy.maximumIntervalMs).toBe(3_600_000);
    expect(RefreshPolicy.rejectedPauseMs).toBe(300_000);
    expect(RefreshPolicy.minimumBackoffMs).toBe(60_000);
  });
});

describe('RefreshPolicy.clampInterval', () => {
  it('clamps to 300..3600 seconds', () => {
    expect(RefreshPolicy.clampInterval(5)).toBe(300_000);
    expect(RefreshPolicy.clampInterval(600)).toBe(600_000);
    expect(RefreshPolicy.clampInterval(99999)).toBe(3_600_000);
  });
});

describe('RefreshPolicy.isDue', () => {
  it('is due when there has been no attempt', () => {
    expect(RefreshPolicy.isDue(1000, null, 300_000)).toBe(true);
  });

  it('is due exactly at the interval', () => {
    expect(RefreshPolicy.isDue(300_000, 0, 300_000)).toBe(true);
  });

  it('is not due before the interval', () => {
    expect(RefreshPolicy.isDue(299_999, 0, 300_000)).toBe(false);
  });
});

describe('RefreshPolicy.backoff', () => {
  it('honours Retry-After', () => {
    expect(RefreshPolicy.backoff(90_000, 300_000)).toBe(90_000);
  });

  it('treats a negative Retry-After as zero', () => {
    expect(RefreshPolicy.backoff(-5, 300_000)).toBe(0);
  });

  it('uses half the interval when there is no Retry-After', () => {
    expect(RefreshPolicy.backoff(null, 600_000)).toBe(300_000);
  });

  it('never goes below the minimum backoff', () => {
    // Half of a 5-minute interval is 2.5 minutes, which is above the 60 s floor.
    expect(RefreshPolicy.backoff(null, 300_000)).toBe(150_000);
    // Half of a 100 s interval is 50 s, which the floor lifts to 60 s.
    expect(RefreshPolicy.backoff(null, 100_000)).toBe(60_000);
  });
});

describe('RefreshGate', () => {
  it('allows the first refresh', () => {
    expect(new RefreshGate().canRefresh(0, 300_000, false)).toBe(true);
  });

  it('blocks a second automatic refresh inside the interval', () => {
    const gate = new RefreshGate();
    gate.recordAttempt(0);

    expect(gate.canRefresh(1000, 300_000, false)).toBe(false);
  });

  it('lets a manual refresh bypass the interval floor', () => {
    const gate = new RefreshGate();
    gate.recordAttempt(0);

    expect(gate.canRefresh(1000, 300_000, true)).toBe(true);
  });

  it('blocks everything during a rate-limit deferral, including manual refreshes', () => {
    const gate = new RefreshGate();
    gate.defer(0, 5 * MINUTE);

    expect(gate.canRefresh(MINUTE, 300_000, false)).toBe(false);
    expect(gate.canRefresh(MINUTE, 300_000, true)).toBe(false);
  });

  it('allows refreshes again once the deferral expires', () => {
    const gate = new RefreshGate();
    gate.defer(0, 5 * MINUTE);

    expect(gate.canRefresh(5 * MINUTE, 300_000, false)).toBe(true);
  });

  it('blocks only automatic refreshes during the post-rejection pause', () => {
    const gate = new RefreshGate();
    gate.recordRejected(0);

    expect(gate.canRefresh(MINUTE, 300_000, false)).toBe(false);
    expect(gate.canRefresh(MINUTE, 300_000, true)).toBe(true);
  });

  it('clears both pauses when an attempt is recorded', () => {
    const gate = new RefreshGate();
    gate.defer(0, 5 * MINUTE);
    gate.recordRejected(0);
    gate.recordAttempt(0);

    // The deferral and rejection pause are gone, so only the interval floor applies.
    expect(gate.canRefresh(1000, 300_000, true)).toBe(true);
    expect(gate.canRefresh(1000, 300_000, false)).toBe(false);
    expect(gate.canRefresh(300_000, 300_000, false)).toBe(true);
  });

  it('remembers the last attempt', () => {
    const gate = new RefreshGate();
    gate.recordAttempt(1234);

    expect(gate.lastAttempt).toBe(1234);
  });
});
