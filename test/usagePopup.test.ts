// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import { beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeItem {
  label: string;
  description?: string;
  kind?: number;
}

const state = {
  title: '',
  placeholder: '',
  items: [] as FakeItem[],
  buttons: [] as { iconPath: { id: string }; tooltip?: string }[],
  shown: 0,
  disposed: 0,
  hide: undefined as (() => void) | undefined,
  triggerButton: undefined as ((button: unknown) => void) | undefined,
  accept: undefined as (() => void) | undefined,
  selected: [] as FakeItem[],
};

const quickPick = {
  get title() {
    return state.title;
  },
  set title(value: string) {
    state.title = value;
  },
  get placeholder() {
    return state.placeholder;
  },
  set placeholder(value: string) {
    state.placeholder = value;
  },
  get items() {
    return state.items;
  },
  set items(value: FakeItem[]) {
    state.items = value;
  },
  get buttons() {
    return state.buttons;
  },
  set buttons(value: { iconPath: { id: string }; tooltip?: string }[]) {
    state.buttons = value;
  },
  get selectedItems() {
    return state.selected;
  },
  ignoreFocusOut: false,
  show() {
    state.shown++;
  },
  hide() {
    state.hide?.();
  },
  dispose() {
    state.disposed++;
  },
  onDidTriggerButton(callback: (button: unknown) => void) {
    state.triggerButton = callback;
    return { dispose() {} };
  },
  onDidAccept(callback: () => void) {
    state.accept = callback;
    return { dispose() {} };
  },
  onDidHide(callback: () => void) {
    state.hide = callback;
    return { dispose() {} };
  },
};

vi.mock('vscode', () => ({
  QuickPickItemKind: { Separator: -1, Default: 0 },
  ThemeIcon: class {
    constructor(readonly id: string) {}
  },
  window: { createQuickPick: () => quickPick },
}));

import { UsagePopup } from '../src/ui/usagePopup';
import { toPanelModel } from '../src/ui/panelModel';
import { KeyUsageSnapshot } from '../src/models/snapshot';
import { OpenRouterSettings } from '../src/services/settings';
import { UsageView } from '../src/services/usageController';
import { StatusBarState } from '../src/services/statusBarModel';
import { renderStatusBar } from '../src/services/statusBarPresenter';

function viewFor(spent: number, limit: number, warnPercent = 80): InstanceType<typeof UsageView> {
  const snapshot = KeyUsageSnapshot.fromDto(
    {
      label: 'production-key',
      usage: 142.19,
      usage_daily: 0.84,
      usage_weekly: spent,
      usage_monthly: spent,
      byok_usage: 3.1,
      effective_budget: {
        limit_usd: limit,
        spend_usd: spent,
        remaining_usd: limit - spent,
        reset_interval: 'weekly',
        resets_at: '2026-03-09T00:00:00.000Z',
      },
    },
    new Date('2026-03-04T05:06:07.000Z'),
  );

  const settings = new OpenRouterSettings();
  settings.warnPercent = warnPercent;
  const statusBar = renderStatusBar(snapshot, StatusBarState.Normal, settings, spent / limit >= 0.8);
  return new UsageView(StatusBarState.Normal, snapshot, statusBar, spent / limit >= 0.8);
}

function labels(): string[] {
  return state.items.filter((item) => item.kind !== -1).map((item) => item.label);
}

function descriptions(): string[] {
  return state.items.filter((item) => item.kind !== -1).map((item) => item.description ?? '');
}

beforeEach(() => {
  UsagePopup.disposeCurrent();

  state.title = '';
  state.placeholder = '';
  state.items = [];
  state.buttons = [];
  state.shown = 0;
  state.disposed = 0;
  state.hide = undefined;
  state.triggerButton = undefined;
  state.accept = undefined;
  state.selected = [];
});

describe('UsagePopup', () => {
  it('shows a quick pick rather than an editor tab', () => {
    UsagePopup.show(() => {});

    expect(state.shown).toBe(1);
  });

  it('offers the four title-bar buttons', () => {
    UsagePopup.show(() => {});

    expect(state.buttons.map((button) => button.iconPath.id)).toEqual([
      'refresh',
      'copy',
      'gear',
      'link-external',
    ]);
  });

  it('reports each title-bar button as its action', () => {
    const actions: string[] = [];
    UsagePopup.show((action: string) => actions.push(action));

    for (const button of state.buttons) {
      state.triggerButton?.(button);
    }

    expect(actions).toEqual(['refresh', 'copy', 'settings', 'dashboard']);
  });

  it('renders the money rows', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(17.42, 20), new OpenRouterSettings()));

    expect(labels()).toContain('$(credit-card) Limit');
    expect(labels()).toContain('$(pulse) Spent this period');
    expect(labels()).toContain('$(wallet) Remaining');
    expect(descriptions()).toContain('$20.00 / weekly');
    expect(descriptions()).toContain('$17.42');
    expect(descriptions()).toContain('$2.58');
  });

  it('renders the period and lifetime rows', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(17.42, 20), new OpenRouterSettings()));

    expect(labels()).toContain('$(calendar) Today / Week / Month');
    expect(labels()).toContain('$(history) Lifetime (this key)');
    expect(descriptions()).toContain('$142.19');
  });

  it('shows BYOK and free-model rows only when they apply', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(17.42, 20), new OpenRouterSettings()));

    expect(labels()).toContain('$(plug) BYOK usage');
    expect(labels()).not.toContain('$(gift) Free-model requests');
  });

  it('draws the budget bar as block characters', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(17.42, 20), new OpenRouterSettings()));

    const bar = state.items.find((item) => item.label.includes('█') || item.label.includes('░'));
    expect(bar).toBeDefined();
    expect(bar?.label).toHaveLength(20);
    expect(bar?.label.startsWith('█')).toBe(true);
    expect(bar?.description).toContain('87% used');
    expect(bar?.description).toContain('% of period elapsed');
  });

  it('shows the budget warning row at or above the threshold', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(17.42, 20), new OpenRouterSettings()));

    expect(labels()).toContain('$(warning) Budget');
  });

  it('omits the budget warning row below the threshold', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(2, 20), new OpenRouterSettings()));

    expect(labels()).not.toContain('$(warning) Budget');
  });

  it('puts the key label in the title', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(17.42, 20), new OpenRouterSettings()));

    expect(state.title).toBe('OpenRouter Key Usage — production-key');
  });

  it('offers a settings shortcut when no key is configured', () => {
    const actions: string[] = [];
    const popup = UsagePopup.show((action: string) => actions.push(action));
    const settings = new OpenRouterSettings();
    const statusBar = renderStatusBar(null, StatusBarState.NotConfigured, settings, false);
    popup.update(
      toPanelModel(new UsageView(StatusBarState.NotConfigured, null, statusBar, false), settings),
    );

    expect(labels()).toContain('$(key) No API key configured');
    expect(state.placeholder).toBe('No API key configured');

    state.selected = [state.items[0]];
    state.accept?.();
    expect(actions).toEqual(['settings']);
  });

  it('reuses the open popup instead of stacking a second one', () => {
    const first = UsagePopup.show(() => {});
    const second = UsagePopup.show(() => {});

    expect(second).toBe(first);
    expect(state.shown).toBe(2);
  });

  it('disposes once and ignores later updates', () => {
    const popup = UsagePopup.show(() => {});
    popup.update(toPanelModel(viewFor(17.42, 20), new OpenRouterSettings()));
    const before = state.items.length;

    popup.dispose();
    popup.dispose();
    popup.update(toPanelModel(viewFor(2, 20), new OpenRouterSettings()));

    expect(state.disposed).toBe(1);
    expect(state.items.length).toBe(before);
  });

  it('clears the singleton when hidden', () => {
    UsagePopup.show(() => {});
    expect(UsagePopup.isOpen).toBe(true);

    state.hide?.();

    expect(UsagePopup.isOpen).toBe(false);
  });
});
