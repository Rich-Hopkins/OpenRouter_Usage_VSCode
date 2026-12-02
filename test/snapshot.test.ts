// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { KeyUsageSnapshot, formatMoney, formatTimestamp } from '../src/models/snapshot';
import { StatusBarMetric } from '../src/models/metric';
import type { KeyUsageDto } from '../src/models/dtos';

const FETCHED = new Date('2026-03-04T05:06:07.000Z');

function dto(overrides: Partial<KeyUsageDto> = {}): KeyUsageDto {
  return {
    label: 'my key',
    usage: 12.5,
    usage_daily: 0.5,
    usage_weekly: 3.25,
    usage_monthly: 9.75,
    byok_usage: 0,
    is_free_tier: false,
    ...overrides,
  };
}

describe('KeyUsageSnapshot.fromDto', () => {
  it('reads the effective budget when present', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({
        effective_budget: {
          limit_usd: 20,
          spend_usd: 5,
          remaining_usd: 15,
          reset_interval: 'weekly',
          resets_at: '2026-03-09T00:00:00.000Z',
        },
      }),
      FETCHED,
    );

    expect(snapshot.limit).toBe(20);
    expect(snapshot.spentThisPeriod).toBe(5);
    expect(snapshot.remaining).toBe(15);
    expect(snapshot.limitReset).toBe('weekly');
    expect(snapshot.resetsAt?.toISOString()).toBe('2026-03-09T00:00:00.000Z');
  });

  it('falls back to the legacy top-level limit fields', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ limit: 10, limit_remaining: 4, limit_reset: 'monthly' }),
      FETCHED,
    );

    expect(snapshot.limit).toBe(10);
    expect(snapshot.remaining).toBe(4);
    expect(snapshot.spentThisPeriod).toBe(3.25);
    expect(snapshot.limitReset).toBe('monthly');
  });

  it('derives remaining from limit minus spend when limit_remaining is absent', () => {
    const snapshot = KeyUsageSnapshot.fromDto(dto({ limit: 10 }), FETCHED);

    expect(snapshot.remaining).toBeCloseTo(6.75, 10);
  });

  it('treats a missing limit as uncapped', () => {
    const snapshot = KeyUsageSnapshot.fromDto(dto(), FETCHED);

    expect(snapshot.isUncapped).toBe(true);
    expect(snapshot.percentOfBudget).toBeNull();
  });

  it('treats a zero or negative limit as uncapped', () => {
    expect(KeyUsageSnapshot.fromDto(dto({ limit: 0 }), FETCHED).isUncapped).toBe(true);
    expect(KeyUsageSnapshot.fromDto(dto({ limit: -5 }), FETCHED).isUncapped).toBe(true);
  });

  it('computes percent of budget', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ effective_budget: { limit_usd: 20, spend_usd: 5 } }),
      FETCHED,
    );

    expect(snapshot.percentOfBudget).toBe(25);
  });

  it('reads the free-model allowance', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ is_free_tier: true, free_model_daily_requests: { used: 12, limit: 50 } }),
      FETCHED,
    );

    expect(snapshot.isFreeTier).toBe(true);
    expect(snapshot.freeModelUsed).toBe(12);
    expect(snapshot.freeModelLimit).toBe(50);
  });

  it('ignores unparseable timestamps', () => {
    const snapshot = KeyUsageSnapshot.fromDto(dto({ expires_at: 'not a date' }), FETCHED);

    expect(snapshot.expiresAt).toBeNull();
  });

  it('stamps the fetch time', () => {
    expect(KeyUsageSnapshot.fromDto(dto(), FETCHED).fetchedAt).toBe(FETCHED);
  });
});

describe('KeyUsageSnapshot.asStale', () => {
  it('keeps the values and records the reason', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ effective_budget: { limit_usd: 20, spend_usd: 5 } }),
      FETCHED,
    );
    const stale = snapshot.asStale('network down');

    expect(stale.isStale).toBe(true);
    expect(stale.staleReason).toBe('network down');
    expect(stale.limit).toBe(20);
    expect(stale.spentThisPeriod).toBe(5);
    expect(snapshot.isStale).toBe(false);
  });
});

describe('KeyUsageSnapshot.periodElapsedFraction', () => {
  it('is null without a reset time', () => {
    const snapshot = KeyUsageSnapshot.fromDto(dto({ limit: 10 }), FETCHED);

    expect(snapshot.periodElapsedFraction(FETCHED)).toBeNull();
  });

  it('is null for an unknown interval', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ effective_budget: { limit_usd: 10, reset_interval: 'hourly', resets_at: '2026-03-05T00:00:00.000Z' } }),
      FETCHED,
    );

    expect(snapshot.periodElapsedFraction(FETCHED)).toBeNull();
  });

  it('measures a daily period', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ effective_budget: { limit_usd: 10, reset_interval: 'daily', resets_at: '2026-03-05T00:00:00.000Z' } }),
      FETCHED,
    );

    const fraction = snapshot.periodElapsedFraction(new Date('2026-03-04T12:00:00.000Z'));
    expect(fraction).toBeCloseTo(0.5, 6);
  });

  it('clamps to 0 and 1', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ effective_budget: { limit_usd: 10, reset_interval: 'daily', resets_at: '2026-03-05T00:00:00.000Z' } }),
      FETCHED,
    );

    expect(snapshot.periodElapsedFraction(new Date('2020-01-01T00:00:00.000Z'))).toBe(0);
    expect(snapshot.periodElapsedFraction(new Date('2030-01-01T00:00:00.000Z'))).toBe(1);
  });
});

describe('formatMoney', () => {
  it('always shows at least two decimals', () => {
    expect(formatMoney(1.5, 2)).toBe('1.50');
    expect(formatMoney(1.5, 4)).toBe('1.50');
  });

  it('shows up to the configured maximum', () => {
    expect(formatMoney(1.2345, 4)).toBe('1.2345');
    expect(formatMoney(1.2345, 2)).toBe('1.23');
  });

  it('rounds half away from zero', () => {
    expect(formatMoney(1.005, 2)).toBe('1.01');
    expect(formatMoney(2.675, 2)).toBe('2.68');
    expect(formatMoney(-1.005, 2)).toBe('-1.01');
  });

  it('clamps the decimal count to 2..4', () => {
    expect(formatMoney(1.23456, 0)).toBe('1.23');
    expect(formatMoney(1.23456, 9)).toBe('1.2346');
  });

  it('formats zero', () => {
    expect(formatMoney(0, 4)).toBe('0.00');
  });
});

describe('formatTimestamp', () => {
  it('renders UTC as yyyy-MM-dd HH:mm', () => {
    expect(formatTimestamp(new Date('2026-03-04T05:06:07.000Z'))).toBe('2026-03-04 05:06');
  });
});

describe('KeyUsageSnapshot.statusBarText', () => {
  const capped = KeyUsageSnapshot.fromDto(
    dto({
      effective_budget: {
        limit_usd: 20,
        spend_usd: 5,
        remaining_usd: 15,
        reset_interval: 'weekly',
        resets_at: '2026-03-09T00:00:00.000Z',
      },
    }),
    FETCHED,
  );

  it('renders each metric', () => {
    expect(capped.statusBarText(StatusBarMetric.TodaySpent, false, 2)).toBe('OR Usage Today $0.50');
    expect(capped.statusBarText(StatusBarMetric.WeekSpent, false, 2)).toBe('OR Usage Week $3.25');
    expect(capped.statusBarText(StatusBarMetric.MonthSpent, false, 2)).toBe('OR Usage Month $9.75');
    expect(capped.statusBarText(StatusBarMetric.Remaining, false, 2)).toBe('OR Usage Remaining $15.00');
    expect(capped.statusBarText(StatusBarMetric.Limit, false, 2)).toBe('OR Usage Limit $20.00 Weekly');
    expect(capped.statusBarText(StatusBarMetric.PercentOfBudget, false, 2)).toBe('OR Usage 25.0% of $20');
  });

  it('renders spent / remaining', () => {
    expect(capped.statusBarText(StatusBarMetric.SpentOfRemaining, false, 2)).toBe(
      'OR Usage $5.00 / $15.00',
    );
  });

  it('renders spent / remaining for an uncapped key', () => {
    const uncapped = KeyUsageSnapshot.fromDto(dto(), FETCHED);

    expect(uncapped.statusBarText(StatusBarMetric.SpentOfRemaining, false, 2)).toBe(
      'OR Usage $3.25 / none (uncapped)',
    );
  });

  it('honours the decimal setting in spent / remaining', () => {
    expect(capped.statusBarText(StatusBarMetric.SpentOfRemaining, false, 4)).toBe(
      'OR Usage $5.00 / $15.00',
    );
  });

  it('overrides the metric with spent / limit', () => {
    expect(capped.statusBarText(StatusBarMetric.TodaySpent, true, 2)).toBe('OR Usage $5.00 / $20.00');
  });

  it('ignores the override when uncapped', () => {
    const uncapped = KeyUsageSnapshot.fromDto(dto(), FETCHED);

    expect(uncapped.statusBarText(StatusBarMetric.Remaining, true, 2)).toBe(
      'OR Usage Remaining none (uncapped)',
    );
    expect(uncapped.statusBarText(StatusBarMetric.Limit, false, 2)).toBe('OR Usage Limit none (uncapped)');
    expect(uncapped.statusBarText(StatusBarMetric.PercentOfBudget, false, 2)).toBe('OR Usage no limit');
  });

  it('uses a compact limit in the percent metric', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ effective_budget: { limit_usd: 20.5, spend_usd: 5 } }),
      FETCHED,
    );

    expect(snapshot.statusBarText(StatusBarMetric.PercentOfBudget, false, 2)).toBe(
      'OR Usage 24.4% of $20.5',
    );
  });
});

describe('KeyUsageSnapshot.tooltip', () => {
  it('describes a capped key', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({
        effective_budget: {
          limit_usd: 20,
          spend_usd: 5,
          reset_interval: 'weekly',
          resets_at: '2026-03-09T00:00:00.000Z',
        },
      }),
      FETCHED,
    );

    expect(snapshot.tooltip()).toBe('Spent $5.00 of $20.00 weekly · resets 2026-03-09 00:00');
  });

  it('describes an uncapped key', () => {
    expect(KeyUsageSnapshot.fromDto(dto(), FETCHED).tooltip()).toBe('Spent $3.25 · uncapped');
  });

  it('appends the stale reason', () => {
    const stale = KeyUsageSnapshot.fromDto(dto(), FETCHED).asStale('network down');

    expect(stale.tooltip()).toBe('Spent $3.25 · uncapped · network down');
  });
});

describe('KeyUsageSnapshot.summary', () => {
  it('pads labels to 22 characters and trims trailing blank lines', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({
        effective_budget: {
          limit_usd: 20,
          spend_usd: 5,
          remaining_usd: 15,
          reset_interval: 'weekly',
          resets_at: '2026-03-09T00:00:00.000Z',
        },
      }),
      FETCHED,
    );

    const lines = snapshot.summary(2, 80).split('\n');

    expect(lines[0]).toBe('OpenRouter key usage');
    expect(lines[1]).toBe('Key                   my key');
    expect(lines[2]).toBe('Resets                2026-03-09 00:00');
    expect(lines).toContain('Limit                 $20.00 / weekly');
    expect(lines).toContain('Spent this period     $5.00');
    expect(lines).toContain('Remaining             $15.00');
    expect(lines).toContain('Lifetime (this key)   $12.50');
    expect(lines[lines.length - 1]).not.toBe('');
  });

  it('omits BYOK when zero and includes it when non-zero', () => {
    expect(KeyUsageSnapshot.fromDto(dto(), FETCHED).summary(2, 80)).not.toContain('BYOK');

    const withByok = KeyUsageSnapshot.fromDto(dto({ byok_usage: 1.5 }), FETCHED).summary(2, 80);
    expect(withByok).toContain('BYOK usage            $1.50');
  });

  it('includes the free-model row on the free tier', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ is_free_tier: true, free_model_daily_requests: { used: 3, limit: 50 } }),
      FETCHED,
    );

    expect(snapshot.summary(2, 80)).toContain('Free-model requests   3 / 50 today');
  });

  it('includes the budget row only at or above the warn threshold', () => {
    const snapshot = KeyUsageSnapshot.fromDto(
      dto({ effective_budget: { limit_usd: 20, spend_usd: 17 } }),
      FETCHED,
    );

    expect(snapshot.summary(2, 80)).toContain('Budget                85% used ($17.00 of $20.00)');
    expect(snapshot.summary(2, 90)).not.toContain('Budget');
  });

  it('includes the stale status row', () => {
    const stale = KeyUsageSnapshot.fromDto(dto(), FETCHED).asStale('network down');

    expect(stale.summary(2, 80)).toContain('Status                stale — network down');
  });
});
