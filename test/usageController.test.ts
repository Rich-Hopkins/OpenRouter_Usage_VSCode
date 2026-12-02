// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { KeyUsageSnapshot } from '../src/models/snapshot';
import { KeyResolver, type SecretStore } from '../src/services/keyResolution';
import { KeyUsageResult } from '../src/services/keyUsageResult';
import type { OpenRouterClient } from '../src/services/openRouterClient';
import { OpenRouterSettings } from '../src/services/settings';
import { StatusBarState } from '../src/services/statusBarModel';
import { UsageController } from '../src/services/usageController';

class FakeStore implements SecretStore {
  value: string | null = 'stored-key';

  async read(): Promise<string | null> {
    return this.value;
  }

  async write(key: string): Promise<void> {
    this.value = key;
  }

  async clear(): Promise<void> {
    this.value = null;
  }
}

class FakeClient {
  result: KeyUsageResult = KeyUsageResult.failed('not set');
  calls = 0;

  async getKeyUsage(): Promise<KeyUsageResult> {
    this.calls++;
    return this.result;
  }
}

function snapshot(spent: number, limit: number): KeyUsageSnapshot {
  return KeyUsageSnapshot.fromDto(
    {
      usage_weekly: spent,
      effective_budget: { limit_usd: limit, spend_usd: spent, remaining_usd: limit - spent },
    },
    new Date('2026-03-04T05:06:07.000Z'),
  );
}

function build(options: { key?: string | null; settings?: OpenRouterSettings } = {}) {
  const store = new FakeStore();
  store.value = options.key === undefined ? 'stored-key' : options.key;

  const client = new FakeClient();
  let now = 0;

  const controller = new UsageController(
    client as unknown as OpenRouterClient,
    new KeyResolver(store, () => undefined, false),
    options.settings ?? new OpenRouterSettings(),
    () => now,
  );

  return {
    controller,
    client,
    store,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('UsageController', () => {
  it('starts with no snapshot and a no-data readout', () => {
    const { controller } = build();

    expect(controller.snapshot).toBeNull();
    expect(controller.currentView().statusBar.text).toBe('OR Usage — no data');
  });

  it('reports not configured when no key resolves', async () => {
    const { controller } = build({ key: null });

    const view = await controller.refresh(true);

    expect(view.state).toBe(StatusBarState.NotConfigured);
    expect(view.statusBar.text).toBe('OR Usage — not configured');
  });

  it('stores a successful snapshot', async () => {
    const { controller, client } = build();
    client.result = KeyUsageResult.success(snapshot(5, 20));

    const view = await controller.refresh(true);

    expect(view.state).toBe(StatusBarState.Normal);
    expect(controller.snapshot?.limit).toBe(20);
    expect(view.statusBar.text).toBe('OR Usage Remaining $15.00');
  });

  it('marks the snapshot stale on failure and keeps the values', async () => {
    const { controller, client } = build();
    client.result = KeyUsageResult.success(snapshot(5, 20));
    await controller.refresh(true);

    client.result = KeyUsageResult.failed('network down');
    const view = await controller.refresh(true);

    expect(controller.snapshot?.isStale).toBe(true);
    expect(controller.snapshot?.limit).toBe(20);
    expect(view.statusBar.text).toBe('OR Usage ~Remaining $15.00');
  });

  it('enters the rejected state and pauses automatic refreshes', async () => {
    const { controller, client } = build();
    client.result = KeyUsageResult.rejected('key rejected (401)');

    const view = await controller.refresh(true);

    expect(view.state).toBe(StatusBarState.KeyRejected);
    expect(controller.gate.canRefresh(1000, 300_000, false)).toBe(false);
    expect(controller.gate.canRefresh(1000, 300_000, true)).toBe(true);
  });

  it('defers after a rate limit', async () => {
    const { controller, client } = build();
    client.result = KeyUsageResult.rateLimited(120_000);

    await controller.refresh(true);

    expect(controller.gate.canRefresh(60_000, 300_000, true)).toBe(false);
    expect(controller.gate.canRefresh(120_000, 300_000, true)).toBe(true);
  });

  it('does not refresh again inside the interval', async () => {
    const { controller, client } = build();
    client.result = KeyUsageResult.success(snapshot(5, 20));

    await controller.refresh(false);
    await controller.refresh(false);

    expect(client.calls).toBe(1);
  });

  it('lets a manual refresh bypass the interval', async () => {
    const { controller, client } = build();
    client.result = KeyUsageResult.success(snapshot(5, 20));

    await controller.refresh(false);
    await controller.refresh(true);

    expect(client.calls).toBe(2);
  });

  it('warns once per crossing of the budget threshold', async () => {
    const settings = new OpenRouterSettings();
    settings.warnPercent = 80;
    const { controller, client } = build({ settings });

    client.result = KeyUsageResult.success(snapshot(17, 20));
    expect((await controller.refresh(true)).showBudgetWarning).toBe(true);
    expect((await controller.refresh(true)).showBudgetWarning).toBe(false);

    client.result = KeyUsageResult.success(snapshot(5, 20));
    await controller.refresh(true);

    client.result = KeyUsageResult.success(snapshot(17, 20));
    expect((await controller.refresh(true)).showBudgetWarning).toBe(true);
  });

  it('never warns on a stale snapshot', async () => {
    const settings = new OpenRouterSettings();
    settings.warnPercent = 80;
    const { controller, client } = build({ settings });

    client.result = KeyUsageResult.success(snapshot(17, 20));
    await controller.refresh(true);

    client.result = KeyUsageResult.failed('network down');
    const view = await controller.refresh(true);

    expect(view.showBudgetWarning).toBe(false);
    expect(view.statusBar.accent).toBe('inherit');
  });

  it('clears the snapshot when the key disappears', async () => {
    const { controller, client, store } = build();
    client.result = KeyUsageResult.success(snapshot(5, 20));
    await controller.refresh(true);

    store.value = null;
    const view = await controller.refresh(true);

    expect(view.state).toBe(StatusBarState.NotConfigured);
    expect(controller.snapshot).toBeNull();
  });
});
