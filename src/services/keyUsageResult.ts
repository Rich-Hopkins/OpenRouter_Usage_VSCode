// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import type { KeyUsageSnapshot } from '../models/snapshot';

/** Outcome category of a key-usage fetch. */
export enum KeyUsageStatus {
  Success = 'success',
  NotConfigured = 'notConfigured',
  KeyRejected = 'keyRejected',
  RateLimited = 'rateLimited',
  Failed = 'failed',
}

/** The outcome of one key-usage fetch. */
export class KeyUsageResult {
  private constructor(
    readonly status: KeyUsageStatus,
    readonly snapshot: KeyUsageSnapshot | null,
    readonly error: string | null,
    readonly retryAfterMs: number | null,
  ) {}

  static success(snapshot: KeyUsageSnapshot): KeyUsageResult {
    return new KeyUsageResult(KeyUsageStatus.Success, snapshot, null, null);
  }

  static notConfigured(): KeyUsageResult {
    return new KeyUsageResult(KeyUsageStatus.NotConfigured, null, 'no API key configured', null);
  }

  static rejected(error: string): KeyUsageResult {
    return new KeyUsageResult(KeyUsageStatus.KeyRejected, null, error, null);
  }

  static rateLimited(retryAfterMs: number | null): KeyUsageResult {
    return new KeyUsageResult(KeyUsageStatus.RateLimited, null, 'rate limited', retryAfterMs);
  }

  static failed(error: string): KeyUsageResult {
    return new KeyUsageResult(KeyUsageStatus.Failed, null, error, null);
  }
}
