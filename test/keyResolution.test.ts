// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import {
  KeyResolver,
  KeySource,
  maskKey,
  type SecretStore,
} from '../src/services/keyResolution';

class FakeStore implements SecretStore {
  value: string | null = null;
  throwOnRead = false;

  async read(): Promise<string | null> {
    if (this.throwOnRead) {
      throw new Error('store unavailable');
    }
    return this.value;
  }

  async write(key: string): Promise<void> {
    this.value = key;
  }

  async clear(): Promise<void> {
    this.value = null;
  }
}

function resolver(store: SecretStore, env: Record<string, string> = {}, useEnvironment = true) {
  return new KeyResolver(store, (name) => env[name], useEnvironment);
}

describe('maskKey', () => {
  it('shows the first 8 and last 4 characters', () => {
    expect(maskKey('sk-or-v1-abcdefghijklmnop')).toBe('sk-or-v1…mnop');
  });

  it('shows only the last 4 for a short key', () => {
    expect(maskKey('abcdefgh')).toBe('…efgh');
  });

  it('shows **** for an empty key', () => {
    expect(maskKey('')).toBe('****');
    expect(maskKey(null)).toBe('****');
  });
});

describe('KeyResolver', () => {
  it('prefers the stored key', async () => {
    const store = new FakeStore();
    store.value = 'stored-key';

    const resolution = await resolver(store, { OPENROUTER_API_KEY: 'env-key' }).resolve();

    expect(resolution.key).toBe('stored-key');
    expect(resolution.source).toBe(KeySource.Stored);
  });

  it('falls back to the environment variable', async () => {
    const resolution = await resolver(new FakeStore(), { OPENROUTER_API_KEY: 'env-key' }).resolve();

    expect(resolution.key).toBe('env-key');
    expect(resolution.source).toBe(KeySource.Environment);
  });

  it('ignores the environment variable when disabled', async () => {
    const resolution = await resolver(new FakeStore(), { OPENROUTER_API_KEY: 'env-key' }, false).resolve();

    expect(resolution.key).toBeNull();
    expect(resolution.source).toBe(KeySource.None);
  });

  it('treats whitespace-only values as absent', async () => {
    const store = new FakeStore();
    store.value = '   ';

    const resolution = await resolver(store, { OPENROUTER_API_KEY: '  ' }).resolve();

    expect(resolution.isConfigured).toBe(false);
    expect(resolution.source).toBe(KeySource.None);
  });

  it('trims the resolved key', async () => {
    const store = new FakeStore();
    store.value = '  stored-key  ';

    expect((await resolver(store).resolve()).key).toBe('stored-key');
  });

  it('falls through to the environment when the store throws', async () => {
    const store = new FakeStore();
    store.throwOnRead = true;

    const resolution = await resolver(store, { OPENROUTER_API_KEY: 'env-key' }).resolve();

    expect(resolution.key).toBe('env-key');
    expect(resolution.source).toBe(KeySource.Environment);
  });

  it('reports not configured when nothing is available', async () => {
    const resolution = await resolver(new FakeStore()).resolve();

    expect(resolution.isConfigured).toBe(false);
    expect(resolution.displayText).toBe('(none)');
  });
});

describe('KeyResolution.displayText', () => {
  it('masks a stored key', async () => {
    const store = new FakeStore();
    store.value = 'sk-or-v1-abcdefghijklmnop';

    expect((await resolver(store).resolve()).displayText).toBe('sk-or-v1…mnop');
  });

  it('prefixes an environment key with env:', async () => {
    const resolution = await resolver(new FakeStore(), {
      OPENROUTER_API_KEY: 'sk-or-v1-abcdefghijklmnop',
    }).resolve();

    expect(resolution.displayText).toBe('env: sk-or-v1…mnop');
  });
});
