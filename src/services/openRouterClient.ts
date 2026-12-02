// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import type { KeyUsageResponse } from '../models/dtos';
import { KeyUsageSnapshot } from '../models/snapshot';
import { KeyUsageResult } from './keyUsageResult';

export const KEY_ENDPOINT = 'https://openrouter.ai/api/v1/key';

const REQUEST_TIMEOUT_MS = 15_000;

/** Thin client for `GET https://openrouter.ai/api/v1/key`. */
export class OpenRouterClient {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly clock: () => Date = () => new Date(),
    private readonly timeoutMs: number = REQUEST_TIMEOUT_MS,
  ) {}

  async getKeyUsage(apiKey: string | null, signal?: AbortSignal): Promise<KeyUsageResult> {
    if (apiKey === null || apiKey.trim() === '') {
      return KeyUsageResult.notConfigured();
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort);

    try {
      const response = await this.fetchImpl(KEY_ENDPOINT, {
        method: 'GET',
        headers: {
          Authorization: 'Bearer ' + apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      return await this.mapResponse(response);
    } catch (error) {
      if (isAbortError(error)) {
        return KeyUsageResult.failed('request timed out');
      }
      return KeyUsageResult.failed(describe(error));
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  private async mapResponse(response: Response): Promise<KeyUsageResult> {
    if (response.status === 401 || response.status === 403) {
      return KeyUsageResult.rejected('key rejected (' + response.status + ')');
    }

    if (response.status === 429) {
      return KeyUsageResult.rateLimited(readRetryAfter(response));
    }

    if (!response.ok) {
      return KeyUsageResult.failed(
        'HTTP ' + response.status + (response.statusText ? ' ' + response.statusText : ''),
      );
    }

    let body: string;
    try {
      body = await response.text();
    } catch (error) {
      return KeyUsageResult.failed(describe(error));
    }

    let parsed: KeyUsageResponse;
    try {
      parsed = JSON.parse(body) as KeyUsageResponse;
    } catch (error) {
      return KeyUsageResult.failed('invalid response: ' + describe(error));
    }

    const dto = parsed?.data;
    if (dto === null || dto === undefined || typeof dto !== 'object') {
      return KeyUsageResult.failed('response contained no data');
    }

    try {
      return KeyUsageResult.success(KeyUsageSnapshot.fromDto(dto, this.clock()));
    } catch (error) {
      return KeyUsageResult.failed('invalid response: ' + describe(error));
    }
  }
}

function readRetryAfter(response: Response): number | null {
  const header = response.headers.get('retry-after');
  if (header === null || header.trim() === '') {
    return null;
  }

  const seconds = Number(header);
  if (Number.isFinite(seconds)) {
    return Math.max(0, Math.trunc(seconds * 1000));
  }

  const date = Date.parse(header);
  if (Number.isNaN(date)) {
    return null;
  }

  return Math.max(0, date - Date.now());
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    ((error as { name?: string }).name === 'AbortError' ||
      (error as { name?: string }).name === 'TimeoutError')
  );
}

function describe(error: unknown): string {
  if (error instanceof Error) {
    return error.message.trim() === '' ? error.name : error.message;
  }
  return String(error);
}
