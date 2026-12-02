// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** Wire shape of the `data` object returned by `GET /api/v1/key`. */
export interface KeyUsageDto {
  label?: string | null;
  limit?: number | null;
  limit_reset?: string | null;
  limit_remaining?: number | null;
  usage?: number | null;
  usage_daily?: number | null;
  usage_weekly?: number | null;
  usage_monthly?: number | null;
  byok_usage?: number | null;
  byok_usage_daily?: number | null;
  byok_usage_weekly?: number | null;
  byok_usage_monthly?: number | null;
  is_free_tier?: boolean | null;
  expires_at?: string | null;
  budgets?: BudgetDto[] | null;
  effective_budget?: EffectiveBudgetDto | null;
  free_model_daily_requests?: FreeModelRequestsDto | null;
}

/** One entry of the `budgets` array returned by the OpenRouter key endpoint. */
export interface BudgetDto {
  limit_usd?: number | null;
  spend_usd?: number | null;
  reset_interval?: string | null;
  resets_at?: string | null;
}

/**
 * The budget that actually applies to the key, already resolved by OpenRouter from the
 * key-level and account-level budgets.
 */
export interface EffectiveBudgetDto {
  scope?: string | null;
  limit_usd?: number | null;
  spend_usd?: number | null;
  remaining_usd?: number | null;
  reset_interval?: string | null;
  resets_at?: string | null;
  include_byok?: boolean | null;
}

/** Daily free-model request allowance for the key. */
export interface FreeModelRequestsDto {
  used?: number | null;
  limit?: number | null;
  remaining?: number | null;
}

/** Envelope returned by `GET /api/v1/key`. */
export interface KeyUsageResponse {
  data?: KeyUsageDto | null;
}
