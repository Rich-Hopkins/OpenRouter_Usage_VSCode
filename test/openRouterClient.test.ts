// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { OpenRouterClient, KEY_ENDPOINT } from '../src/services/openRouterClient';
import { KeyUsageStatus } from '../src/services/keyUsageResult';

const CLOCK = () => new Date('2026-03-04T05:06:07.000Z');

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function clientWith(response: Response | (() => Promise<Response>)): OpenRouterClient {
  const fetchImpl = (async () =>
    typeof response === 'function' ? response() : response) as unknown as typeof fetch;
  return new OpenRouterClient(fetchImpl, CLOCK);
}

describe('OpenRouterClient', () => {
  it('uses the documented endpoint', () => {
    expect(KEY_ENDPOINT).toBe('https://openrouter.ai/api/v1/key');
  });

  it('returns NotConfigured for a blank key without making a request', async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return jsonResponse({});
    }) as unknown as typeof fetch;

    const result = await new OpenRouterClient(fetchImpl, CLOCK).getKeyUsage('   ');

    expect(result.status).toBe(KeyUsageStatus.NotConfigured);
    expect(called).toBe(false);
  });

  it('sends the key as a bearer token', async () => {
    let authorization: string | undefined;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      authorization = (init.headers as Record<string, string>).Authorization;
      return jsonResponse({ data: { usage_weekly: 1 } });
    }) as unknown as typeof fetch;

    await new OpenRouterClient(fetchImpl, CLOCK).getKeyUsage('secret');

    expect(authorization).toBe('Bearer secret');
  });

  it('maps a successful response to a snapshot', async () => {
    const result = await clientWith(
      jsonResponse({ data: { label: 'k', usage_weekly: 2, effective_budget: { limit_usd: 10, spend_usd: 2 } } }),
    ).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.Success);
    expect(result.snapshot?.limit).toBe(10);
    expect(result.snapshot?.fetchedAt).toEqual(CLOCK());
  });

  it('fails when the response has no data object', async () => {
    const result = await clientWith(jsonResponse({})).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.Failed);
    expect(result.error).toBe('response contained no data');
  });

  it('fails on malformed JSON', async () => {
    const response = new Response('{not json', { status: 200 });
    const result = await clientWith(response).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.Failed);
    expect(result.error).toMatch(/^invalid response: /);
  });

  it('rejects 401 and 403', async () => {
    expect((await clientWith(jsonResponse({}, 401)).getKeyUsage('secret')).status).toBe(
      KeyUsageStatus.KeyRejected,
    );
    expect((await clientWith(jsonResponse({}, 403)).getKeyUsage('secret')).status).toBe(
      KeyUsageStatus.KeyRejected,
    );
  });

  it('reports a rate limit with Retry-After seconds', async () => {
    const result = await clientWith(jsonResponse({}, 429, { 'retry-after': '90' })).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.RateLimited);
    expect(result.retryAfterMs).toBe(90_000);
  });

  it('reports a rate limit without Retry-After', async () => {
    const result = await clientWith(jsonResponse({}, 429)).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.RateLimited);
    expect(result.retryAfterMs).toBeNull();
  });

  it('fails on any other non-2xx status', async () => {
    const result = await clientWith(jsonResponse({}, 500)).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.Failed);
    expect(result.error).toMatch(/^HTTP 500/);
  });

  it('reports a timeout as a failure', async () => {
    const fetchImpl = (async () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    }) as unknown as typeof fetch;

    const result = await new OpenRouterClient(fetchImpl, CLOCK).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.Failed);
    expect(result.error).toBe('request timed out');
  });

  it('reports any other exception message', async () => {
    const fetchImpl = (async () => {
      throw new Error('socket hang up');
    }) as unknown as typeof fetch;

    const result = await new OpenRouterClient(fetchImpl, CLOCK).getKeyUsage('secret');

    expect(result.status).toBe(KeyUsageStatus.Failed);
    expect(result.error).toBe('socket hang up');
  });
});
