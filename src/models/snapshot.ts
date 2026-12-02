// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import type { KeyUsageDto } from './dtos';
import { StatusBarMetric } from './metric';

export const SHORT_NAME = 'OR Usage';

const PREFIX = 'OR Usage ';

interface SnapshotInit {
  label: string | null;
  limit: number | null;
  limitReset: string | null;
  remaining: number | null;
  spentThisPeriod: number;
  todaySpent: number;
  weekSpent: number;
  monthSpent: number;
  lifetimeSpent: number;
  byokUsage: number;
  isFreeTier: boolean;
  freeModelUsed: number;
  freeModelLimit: number;
  resetsAt: Date | null;
  expiresAt: Date | null;
  fetchedAt: Date;
  isStale?: boolean;
  staleReason?: string | null;
}

/** An immutable, presentation-ready view of one successful key-usage fetch. */
export class KeyUsageSnapshot {
  readonly label: string | null;
  readonly limit: number | null;
  readonly limitReset: string | null;
  readonly remaining: number | null;
  readonly spentThisPeriod: number;
  readonly todaySpent: number;
  readonly weekSpent: number;
  readonly monthSpent: number;
  readonly lifetimeSpent: number;
  readonly byokUsage: number;
  readonly isFreeTier: boolean;
  readonly freeModelUsed: number;
  readonly freeModelLimit: number;
  readonly resetsAt: Date | null;
  readonly expiresAt: Date | null;
  readonly fetchedAt: Date;
  readonly isStale: boolean;
  readonly staleReason: string | null;

  private constructor(init: SnapshotInit) {
    this.label = init.label;
    this.limit = init.limit;
    this.limitReset = init.limitReset;
    this.remaining = init.remaining;
    this.spentThisPeriod = init.spentThisPeriod;
    this.todaySpent = init.todaySpent;
    this.weekSpent = init.weekSpent;
    this.monthSpent = init.monthSpent;
    this.lifetimeSpent = init.lifetimeSpent;
    this.byokUsage = init.byokUsage;
    this.isFreeTier = init.isFreeTier;
    this.freeModelUsed = init.freeModelUsed;
    this.freeModelLimit = init.freeModelLimit;
    this.resetsAt = init.resetsAt;
    this.expiresAt = init.expiresAt;
    this.fetchedAt = init.fetchedAt;
    this.isStale = init.isStale ?? false;
    this.staleReason = init.staleReason ?? null;
  }

  /** True when the key has no positive budget limit. */
  get isUncapped(): boolean {
    return this.limit === null || this.limit <= 0;
  }

  /** Spend as a percentage of the budget limit, or null when uncapped. */
  get percentOfBudget(): number | null {
    return this.isUncapped ? null : (this.spentThisPeriod / (this.limit as number)) * 100;
  }

  static fromDto(dto: KeyUsageDto, fetchedAt: Date): KeyUsageSnapshot {
    if (dto === null || typeof dto !== 'object') {
      throw new TypeError('dto must be an object');
    }

    const budget = dto.effective_budget ?? null;

    let limit: number | null;
    let limitReset: string | null;
    let resetsAt: Date | null;
    let spentThisPeriod: number;
    let remaining: number | null;

    if (budget !== null) {
      limit = num(budget.limit_usd);
      limitReset = budget.reset_interval ?? null;
      resetsAt = parseTimestamp(budget.resets_at);
      spentThisPeriod = num(budget.spend_usd) ?? num(dto.usage_weekly) ?? 0;
      remaining =
        num(budget.remaining_usd) ??
        (limit !== null ? limit - spentThisPeriod : num(dto.limit_remaining));
    } else {
      limit = num(dto.limit);
      limitReset = dto.limit_reset ?? null;
      resetsAt = null;
      spentThisPeriod = num(dto.usage_weekly) ?? 0;
      remaining = num(dto.limit_remaining) ?? (limit !== null ? limit - spentThisPeriod : null);
    }

    return new KeyUsageSnapshot({
      label: dto.label ?? null,
      limit,
      limitReset,
      remaining,
      spentThisPeriod,
      todaySpent: num(dto.usage_daily) ?? 0,
      weekSpent: num(dto.usage_weekly) ?? 0,
      monthSpent: num(dto.usage_monthly) ?? 0,
      lifetimeSpent: num(dto.usage) ?? 0,
      byokUsage: num(dto.byok_usage) ?? 0,
      isFreeTier: dto.is_free_tier === true,
      freeModelUsed: num(dto.free_model_daily_requests?.used) ?? 0,
      freeModelLimit: num(dto.free_model_daily_requests?.limit) ?? 0,
      resetsAt,
      expiresAt: parseTimestamp(dto.expires_at),
      fetchedAt,
    });
  }

  /** Returns a copy flagged as stale, keeping the last known values. */
  asStale(reason: string): KeyUsageSnapshot {
    return new KeyUsageSnapshot({
      label: this.label,
      limit: this.limit,
      limitReset: this.limitReset,
      remaining: this.remaining,
      spentThisPeriod: this.spentThisPeriod,
      todaySpent: this.todaySpent,
      weekSpent: this.weekSpent,
      monthSpent: this.monthSpent,
      lifetimeSpent: this.lifetimeSpent,
      byokUsage: this.byokUsage,
      isFreeTier: this.isFreeTier,
      freeModelUsed: this.freeModelUsed,
      freeModelLimit: this.freeModelLimit,
      resetsAt: this.resetsAt,
      expiresAt: this.expiresAt,
      fetchedAt: this.fetchedAt,
      isStale: true,
      staleReason: reason,
    });
  }

  /**
   * How far through the current budget period we are, 0 to 1, or null when the period
   * length or reset time is unknown.
   */
  periodElapsedFraction(now: Date): number | null {
    if (this.resetsAt === null) {
      return null;
    }

    const length = periodLength(this.limitReset);
    if (length === null) {
      return null;
    }

    const resetsAtMs = this.resetsAt.getTime();
    const periodStartMs = resetsAtMs - length;
    const totalMs = resetsAtMs - periodStartMs;
    if (totalMs <= 0) {
      return null;
    }

    const elapsed = (now.getTime() - periodStartMs) / totalMs;
    return Math.max(0, Math.min(1, elapsed));
  }

  statusBarText(metric: StatusBarMetric, showSpentOfLimit: boolean, decimals: number): string {
    if (showSpentOfLimit && !this.isUncapped) {
      return (
        PREFIX +
        '$' +
        formatMoney(this.spentThisPeriod, decimals) +
        ' / $' +
        (this.limit as number).toFixed(clampDecimals(decimals))
      );
    }

    switch (metric) {
      case StatusBarMetric.TodaySpent:
        return PREFIX + 'Today $' + formatMoney(this.todaySpent, decimals);
      case StatusBarMetric.WeekSpent:
        return PREFIX + 'Week $' + formatMoney(this.weekSpent, decimals);
      case StatusBarMetric.MonthSpent:
        return PREFIX + 'Month $' + formatMoney(this.monthSpent, decimals);
      case StatusBarMetric.Remaining:
        return this.remaining !== null
          ? PREFIX + 'Remaining $' + formatMoney(this.remaining, decimals)
          : PREFIX + 'Remaining none (uncapped)';
      case StatusBarMetric.Limit:
        return this.isUncapped
          ? PREFIX + 'Limit none (uncapped)'
          : PREFIX +
              'Limit $' +
              formatMoney(this.limit as number, decimals) +
              ' ' +
              capitalize(this.limitReset);
      case StatusBarMetric.PercentOfBudget:
        return this.percentOfBudget !== null
          ? PREFIX +
              this.percentOfBudget.toFixed(1) +
              '% of $' +
              formatCompact(this.limit as number)
          : PREFIX + 'no limit';
      case StatusBarMetric.SpentOfRemaining:
        return this.remaining !== null
          ? PREFIX +
              '$' +
              formatMoney(this.spentThisPeriod, decimals) +
              ' / $' +
              formatMoney(this.remaining, decimals)
          : PREFIX + '$' + formatMoney(this.spentThisPeriod, decimals) + ' / none (uncapped)';
      default:
        throw new RangeError('Unknown metric: ' + String(metric));
    }
  }

  tooltip(): string {
    let text = 'Spent $' + this.spentThisPeriod.toFixed(2);

    if (this.isUncapped) {
      text += ' · uncapped';
    } else {
      text += ' of $' + (this.limit as number).toFixed(2);
      if (this.limitReset !== null && this.limitReset.trim() !== '') {
        text += ' ' + this.limitReset.toLowerCase();
      }
    }

    if (this.resetsAt !== null) {
      text += ' · resets ' + formatTimestamp(this.resetsAt);
    }

    if (this.isStale && this.staleReason !== null && this.staleReason.trim() !== '') {
      text += ' · ' + this.staleReason;
    }

    return text;
  }

  /** Plain-text summary used by the panel's Copy button. */
  summary(decimals: number, warnPercent: number): string {
    const rows: string[] = [];
    const row = (label: string, value: string) => rows.push(label.padEnd(22) + value);

    rows.push('OpenRouter key usage');
    row('Key', this.label ?? '(unknown)');

    if (this.resetsAt !== null) {
      row('Resets', formatTimestamp(this.resetsAt));
    }

    if (this.expiresAt !== null) {
      row('Expires', formatTimestamp(this.expiresAt));
    }

    row(
      'Limit',
      this.isUncapped
        ? 'none (uncapped)'
        : '$' + formatMoney(this.limit as number, decimals) + ' / ' + (this.limitReset ?? 'period'),
    );
    row('Spent this period', '$' + formatMoney(this.spentThisPeriod, decimals));

    if (this.remaining !== null) {
      row('Remaining', '$' + formatMoney(this.remaining, decimals));
    }

    row('Today', '$' + formatMoney(this.todaySpent, decimals));
    row('Week', '$' + formatMoney(this.weekSpent, decimals));
    row('Month', '$' + formatMoney(this.monthSpent, decimals));
    row('Lifetime (this key)', '$' + formatMoney(this.lifetimeSpent, decimals));

    if (this.byokUsage > 0) {
      row('BYOK usage', '$' + formatMoney(this.byokUsage, decimals));
    }

    if (this.isFreeTier || this.freeModelUsed > 0) {
      row('Free-model requests', this.freeModelUsed + ' / ' + this.freeModelLimit + ' today');
    }

    const percent = this.percentOfBudget;
    if (percent !== null && percent >= warnPercent) {
      row(
        'Budget',
        percent.toFixed(0) +
          '% used ($' +
          this.spentThisPeriod.toFixed(2) +
          ' of $' +
          (this.limit as number).toFixed(2) +
          ')',
      );
    }

    if (this.isStale && this.staleReason !== null && this.staleReason.trim() !== '') {
      row('Status', 'stale — ' + this.staleReason);
    }

    return rows.join('\n').replace(/\s+$/, '');
  }
}

/** Formats money with a fixed minimum of two decimals and up to `decimals`. */
export function formatMoney(value: number, decimals: number): string {
  const places = clampDecimals(decimals);
  const fixed = roundDecimalString(value, places);
  const dot = fixed.indexOf('.');
  let end = fixed.length;
  while (end - 1 > dot + 2 && fixed[end - 1] === '0') {
    end--;
  }
  return fixed.slice(0, end);
}

export function formatTimestamp(value: Date): string {
  const iso = value.toISOString();
  return iso.slice(0, 10) + ' ' + iso.slice(11, 16);
}

function clampDecimals(decimals: number): number {
  if (!Number.isFinite(decimals)) {
    return 2;
  }
  return Math.min(4, Math.max(2, Math.trunc(decimals)));
}

/**
 * Renders `value` with exactly `places` decimals, rounding half away from zero. The rounding is
 * done on a decimal string with guard digits so binary representation noise does not decide the
 * result — `1.005` rounds up, as a person expects, rather than down.
 */
function roundDecimalString(value: number, places: number): string {
  if (!Number.isFinite(value)) {
    return (0).toFixed(places);
  }

  const guard = 6;
  const raw = Math.abs(value).toFixed(places + guard);
  const dot = raw.indexOf('.');
  const intPart = raw.slice(0, dot);
  const fracPart = raw.slice(dot + 1);
  const keep = fracPart.slice(0, places);
  const rest = fracPart.slice(places);

  let scaled = BigInt(intPart + keep);
  if (rest.length > 0 && rest.charCodeAt(0) >= 0x35) {
    scaled += 1n;
  }

  const text = scaled.toString().padStart(places + 1, '0');
  const outInt = text.slice(0, text.length - places);
  const outFrac = text.slice(text.length - places);
  const sign = value < 0 && scaled !== 0n ? '-' : '';
  return sign + outInt + (places > 0 ? '.' + outFrac : '');
}

function formatCompact(value: number): string {
  const fixed = roundDecimalString(value, 2);
  const dot = fixed.indexOf('.');
  let end = fixed.length;
  while (end - 1 > dot && fixed[end - 1] === '0') {
    end--;
  }
  if (end - 1 === dot) {
    end = dot;
  }
  return fixed.slice(0, end);
}

function capitalize(value: string | null): string {
  if (value === null || value === '') {
    return '';
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function num(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseTimestamp(value: string | null | undefined): Date | null {
  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function periodLength(resetInterval: string | null): number | null {
  switch ((resetInterval ?? '').toLowerCase()) {
    case 'daily':
      return 24 * 60 * 60 * 1000;
    case 'weekly':
      return 7 * 24 * 60 * 60 * 1000;
    case 'monthly':
      return 30 * 24 * 60 * 60 * 1000;
    default:
      return null;
  }
}