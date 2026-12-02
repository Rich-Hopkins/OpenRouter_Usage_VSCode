// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import * as vscode from 'vscode';
import { Log } from '../services/log';
import type { PanelModel } from './panelModel';

export type PopupAction = 'refresh' | 'copy' | 'settings' | 'dashboard';

const BAR_CELLS = 20;

const BUTTON_ACTIONS: readonly PopupAction[] = ['refresh', 'copy', 'settings', 'dashboard'];

/**
 * A lightweight popup, rendered as a quick pick so it floats over the editor instead of taking
 * over an editor tab. The richer webview panel remains available for the full layout.
 */
export class UsagePopup {
  private static instance: UsagePopup | undefined;

  private readonly quickPick: vscode.QuickPick<vscode.QuickPickItem>;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly actions = new Map<vscode.QuickPickItem, PopupAction>();
  private disposed = false;

  private constructor(private readonly onAction: (action: PopupAction) => void) {
    this.quickPick = vscode.window.createQuickPick();
    this.quickPick.title = 'OpenRouter Key Usage';
    this.quickPick.ignoreFocusOut = false;
    this.quickPick.buttons = [
      { iconPath: new vscode.ThemeIcon('refresh'), tooltip: 'Refresh' },
      { iconPath: new vscode.ThemeIcon('copy'), tooltip: 'Copy summary' },
      { iconPath: new vscode.ThemeIcon('gear'), tooltip: 'Settings' },
      { iconPath: new vscode.ThemeIcon('link-external'), tooltip: 'Dashboard' },
    ];

    this.quickPick.onDidTriggerButton(
      (button) => {
        const action = BUTTON_ACTIONS[this.quickPick.buttons.indexOf(button)];
        if (action !== undefined) {
          this.onAction(action);
        }
      },
      undefined,
      this.disposables,
    );

    this.quickPick.onDidAccept(
      () => {
        const selected = this.quickPick.selectedItems[0];
        const action = selected === undefined ? undefined : this.actions.get(selected);
        if (action !== undefined) {
          this.onAction(action);
        }
      },
      undefined,
      this.disposables,
    );

    this.quickPick.onDidHide(() => this.dispose(), undefined, this.disposables);
  }

  static show(onAction: (action: PopupAction) => void): UsagePopup {
    if (UsagePopup.instance !== undefined) {
      UsagePopup.instance.quickPick.show();
      return UsagePopup.instance;
    }

    const popup = new UsagePopup(onAction);
    UsagePopup.instance = popup;
    popup.quickPick.show();
    return popup;
  }

  /** Closes the open popup, if any. Used by tests and by shutdown. */
  static disposeCurrent(): void {
    UsagePopup.instance?.dispose();
  }

  static get isOpen(): boolean {
    return UsagePopup.instance !== undefined;
  }

  update(model: PanelModel): void {
    if (this.disposed) {
      return;
    }

    try {
      this.quickPick.title =
        model.label === '' ? 'OpenRouter Key Usage' : 'OpenRouter Key Usage — ' + model.label;
      this.quickPick.placeholder = model.notConfigured
        ? 'No API key configured'
        : 'Usage for this key';
      this.quickPick.items = this.buildItems(model);
    } catch (error) {
      Log.error('Rendering the usage popup failed', error);
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    if (UsagePopup.instance === this) {
      UsagePopup.instance = undefined;
    }

    for (const disposable of this.disposables) {
      try {
        disposable.dispose();
      } catch (error) {
        Log.error('Disposing the usage popup failed', error);
      }
    }

    try {
      this.quickPick.dispose();
    } catch (error) {
      Log.error('Disposing the usage popup failed', error);
    }
  }

  private buildItems(model: PanelModel): vscode.QuickPickItem[] {
    this.actions.clear();
    const items: vscode.QuickPickItem[] = [];

    if (model.notConfigured) {
      this.push(items, '$(key) No API key configured', 'Set one to start tracking spend', 'settings');
      this.push(items, '$(gear) Open settings', '', 'settings');
      return items;
    }

    this.push(items, '$(credit-card) Limit', model.limit);
    this.push(items, '$(pulse) Spent this period', model.spent);
    this.push(items, '$(wallet) Remaining', model.remaining);

    items.push({ label: '', kind: vscode.QuickPickItemKind.Separator });

    this.push(items, '$(calendar) Today / Week / Month', model.periods);
    this.push(items, '$(history) Lifetime (this key)', model.lifetime);
    if (model.showByok) {
      this.push(items, '$(plug) BYOK usage', model.byok);
    }
    if (model.showFree) {
      this.push(items, '$(gift) Free-model requests', model.free);
    }

    if (model.showProgress) {
      items.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
      items.push({ label: bar(model.fillPercent), description: progressSummary(model) });
    }

    if (model.showBudget) {
      items.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
      this.push(items, '$(warning) Budget', model.budget);
    }

    if (model.showStatus) {
      this.push(items, '$(info) Status', model.status);
    }

    return items;
  }

  private push(
    items: vscode.QuickPickItem[],
    label: string,
    description: string,
    action?: PopupAction,
  ): void {
    const item: vscode.QuickPickItem = { label, description };
    items.push(item);
    if (action !== undefined) {
      this.actions.set(item, action);
    }
  }
}

/** Renders the budget bar as block characters, so it reads at a glance in a monospaced popup. */
function bar(percent: number): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = Math.round((clamped / 100) * BAR_CELLS);
  return '█'.repeat(filled) + '░'.repeat(BAR_CELLS - filled);
}

function progressSummary(model: PanelModel): string {
  const parts = [model.fillPercent.toFixed(0) + '% used'];
  if (model.tickPercent !== null) {
    parts.push(model.tickPercent.toFixed(0) + '% of period elapsed');
  }
  return parts.join(' · ');
}
