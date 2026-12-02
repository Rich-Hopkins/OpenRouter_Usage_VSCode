// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import * as vscode from 'vscode';
import { KeyResolver } from './services/keyResolution';
import { Log } from './services/log';
import { OpenRouterClient } from './services/openRouterClient';
import { OpenRouterSettings } from './services/settings';
import { StatusBarAccent } from './services/statusBarModel';
import { UsageController, type UsageView } from './services/usageController';
import { VsCodeSecretStore } from './services/vsCodeSecretStore';
import { toPanelModel } from './ui/panelModel';
import { UsagePanel } from './ui/usagePanel';
import { UsagePopup } from './ui/usagePopup';

type PanelAction = 'refresh' | 'copy' | 'settings' | 'dashboard';

const TIMER_TICK_MS = 15_000;

const DASHBOARD_URL = 'https://openrouter.ai/settings/credits';

const CONFIG_SECTION = 'openrouterUsage';

/** Owns the status bar item, the refresh timer and the panel. */
class UsageHost implements vscode.Disposable {
  private readonly statusBarItem: vscode.StatusBarItem;
  private readonly store: VsCodeSecretStore;
  private readonly controller: UsageController;
  private readonly timer: NodeJS.Timeout;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly abort = new AbortController();

  private panel: UsagePanel | undefined;
  private popup: UsagePopup | undefined;
  private refreshing = false;
  private disposed = false;

  constructor(private readonly context: vscode.ExtensionContext) {
    this.store = new VsCodeSecretStore(context.secrets);

    const settings = readSettings();
    this.controller = new UsageController(
      new OpenRouterClient(),
      new KeyResolver(this.store, (name) => process.env[name], settings.useEnvironmentVariable),
      settings,
    );

    this.statusBarItem = vscode.window.createStatusBarItem(
      'openrouterUsage.readout',
      vscode.StatusBarAlignment.Right,
      100,
    );
    this.statusBarItem.name = 'OpenRouter Key Usage';
    this.statusBarItem.command = 'openrouterUsage.showPanel';

    this.disposables.push(
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration(CONFIG_SECTION)) {
          void this.applySettings();
        }
      }),
      vscode.window.onDidChangeWindowState((state) => {
        if (state.focused) {
          void this.refresh(false);
        }
      }),
    );

    this.timer = setInterval(() => void this.refresh(false), TIMER_TICK_MS);
  }

  async start(): Promise<void> {
    try {
      this.render(this.controller.currentView());

      if (this.controller.settings.showInStatusBar) {
        this.statusBarItem.show();
      }

      await this.refresh(false);
    } catch (error) {
      Log.error('Starting the usage readout failed', error);
    }
  }

  async refresh(manual: boolean, showSpinner = false): Promise<void> {
    if (this.disposed || this.refreshing) {
      return;
    }

    if (!manual && !this.controller.settings.shouldPoll(vscode.window.state.focused)) {
      return;
    }

    this.refreshing = true;
    try {
      if (showSpinner) {
        this.panel?.setBusy(true);
      }

      const before = this.controller.snapshot;
      const view = await this.controller.refresh(manual, this.abort.signal);

      if (before !== view.snapshot) {
        Log.write('Fetch ' + (manual ? '(manual) ' : '') + '→ ' + view.statusBar.text);
      }

      this.render(view);
    } catch (error) {
      if (!isAbort(error)) {
        Log.error('Refreshing usage failed', error);
      }
    } finally {
      if (showSpinner) {
        this.panel?.setBusy(false);
      }
      this.refreshing = false;
    }
  }

  async applySettings(): Promise<void> {
    try {
      const settings = readSettings();
      this.controller.settings = settings;

      if (!settings.showInStatusBar) {
        this.statusBarItem.hide();
        this.render(this.controller.currentView());
        return;
      }

      this.statusBarItem.show();
      this.render(this.controller.currentView());
      await this.refresh(true);
    } catch (error) {
      Log.error('Applying settings failed', error);
    }
  }

  showPanel(): void {
    try {
      if (this.controller.settings.presentation === 'panel') {
        this.showWebviewPanel();
      } else {
        this.showQuickPickPopup();
      }
    } catch (error) {
      Log.error('Opening the usage popup failed', error);
    }
  }

  private showQuickPickPopup(): void {
    const popup = UsagePopup.show((action) => void this.onPanelAction(action));
    this.popup = popup;
    popup.update(toPanelModel(this.controller.currentView(), this.controller.settings));
    void this.refresh(true);
  }

  private showWebviewPanel(): void {
    const panel = UsagePanel.show(this.context.extensionUri, (action) => void this.onPanelAction(action));
    this.panel = panel;
    panel.onDidDispose(() => {
      if (this.panel === panel) {
        this.panel = undefined;
      }
    });
    panel.update(toPanelModel(this.controller.currentView(), this.controller.settings));
    void this.refresh(true);
  }
  async copySummary(): Promise<void> {
    try {
      const snapshot = this.controller.snapshot;
      if (snapshot === null) {
        void vscode.window.showInformationMessage('No OpenRouter usage data yet.');
        return;
      }

      const settings = this.controller.settings;
      await vscode.env.clipboard.writeText(snapshot.summary(settings.decimalPlaces, settings.warnPercent));
      this.panel?.showCopied();
      void vscode.window.setStatusBarMessage('OpenRouter summary copied', 2000);
    } catch (error) {
      Log.error('Copying the summary failed', error);
    }
  }

  async setApiKey(): Promise<void> {
    try {
      const value = await vscode.window.showInputBox({
        title: 'OpenRouter API Key',
        prompt: 'Stored in the OS keychain. Leave blank to keep the current key.',
        password: true,
        ignoreFocusOut: true,
        placeHolder: 'sk-or-v1-…',
      });

      if (value === undefined || value.trim() === '') {
        return;
      }

      await this.store.write(value);
      Log.write('Stored key updated.');
      void vscode.window.showInformationMessage('OpenRouter API key saved.');
      await this.refresh(true);
    } catch (error) {
      Log.error('Saving the key failed', error);
      void vscode.window.showErrorMessage('Could not save the OpenRouter API key.');
    }
  }

  async clearApiKey(): Promise<void> {
    try {
      const choice = await vscode.window.showWarningMessage(
        'Delete the OpenRouter API key stored on this machine?',
        { modal: true },
        'Delete',
      );

      if (choice !== 'Delete') {
        return;
      }

      await this.store.clear();
      Log.write('Stored key cleared.');
      void vscode.window.showInformationMessage('OpenRouter API key cleared.');
      await this.refresh(true);
    } catch (error) {
      Log.error('Clearing the key failed', error);
    }
  }

  openSettings(): void {
    void vscode.commands.executeCommand('workbench.action.openSettings', CONFIG_SECTION);
  }

  openDashboard(): void {
    void vscode.env.openExternal(vscode.Uri.parse(DASHBOARD_URL));
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    try {
      clearInterval(this.timer);
      this.abort.abort();
      this.panel?.dispose();
      this.panel = undefined;
      this.popup?.dispose();
      this.popup = undefined;
      this.statusBarItem.dispose();

      for (const disposable of this.disposables) {
        disposable.dispose();
      }
    } catch (error) {
      Log.error('Shutting the usage readout down failed', error);
    }
  }

  private async onPanelAction(action: PanelAction): Promise<void> {
    switch (action) {
      case 'refresh':
        await this.refresh(true, true);
        break;
      case 'copy':
        await this.copySummary();
        break;
      case 'settings':
        this.openSettings();
        break;
      case 'dashboard':
        this.openDashboard();
        break;
    }
  }

  private render(view: UsageView): void {
    try {
      const settings = this.controller.settings;

      this.statusBarItem.text = view.statusBar.text;
      this.statusBarItem.tooltip = buildTooltip(view);
      this.statusBarItem.color = accentColor(view.statusBar.accent);
      this.statusBarItem.backgroundColor = backgroundColor(view.statusBar.accent);

      if (settings.showInStatusBar) {
        this.statusBarItem.show();
      } else {
        this.statusBarItem.hide();
      }

      const model = toPanelModel(view, settings);
      this.panel?.update(model);
      this.popup?.update(model);
    } catch (error) {
      Log.error('Rendering usage failed', error);
    }
  }
}

function buildTooltip(view: UsageView): vscode.MarkdownString {
  const tooltip = new vscode.MarkdownString();
  tooltip.appendText(view.statusBar.tooltip);
  tooltip.appendMarkdown('\n\n---\n\n');
  tooltip.appendMarkdown('$(gear) [Settings](command:openrouterUsage.openSettings)');
  tooltip.appendMarkdown(' · $(refresh) [Refresh](command:openrouterUsage.refresh)');
  tooltip.appendMarkdown(' · $(link-external) [Dashboard](command:openrouterUsage.openDashboard)');
  tooltip.isTrusted = true;
  tooltip.supportThemeIcons = true;
  return tooltip;
}

function accentColor(accent: StatusBarAccent): vscode.ThemeColor | undefined {
  switch (accent) {
    case StatusBarAccent.Error:
      return new vscode.ThemeColor('statusBarItem.errorForeground');
    case StatusBarAccent.Warning:
      return new vscode.ThemeColor('statusBarItem.warningForeground');
    default:
      return undefined;
  }
}

function backgroundColor(accent: StatusBarAccent): vscode.ThemeColor | undefined {
  switch (accent) {
    case StatusBarAccent.Error:
      return new vscode.ThemeColor('statusBarItem.errorBackground');
    case StatusBarAccent.Warning:
      return new vscode.ThemeColor('statusBarItem.warningBackground');
    default:
      return undefined;
  }
}

function readSettings(): OpenRouterSettings {
  try {
    const raw = vscode.workspace.getConfiguration(CONFIG_SECTION);
    return OpenRouterSettings.fromRaw({
      useEnvironmentVariable: raw.get('useEnvironmentVariable'),
      showInStatusBar: raw.get('showInStatusBar'),
      metric: raw.get('metric'),
      showSpentOfLimit: raw.get('showSpentOfLimit'),
      showFreeModelCounter: raw.get('showFreeModelCounter'),
      pauseWhenInactive: raw.get('pauseWhenInactive'),
      presentation: raw.get('presentation'),
      decimalPlaces: raw.get('decimalPlaces'),
      warnPercent: raw.get('warnPercent'),
      refreshIntervalSeconds: raw.get('refreshIntervalSeconds'),
    });
  } catch (error) {
    Log.error('Reading settings failed', error);
    return new OpenRouterSettings();
  }
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

export function activate(context: vscode.ExtensionContext): void {
  const channel = vscode.window.createOutputChannel(Log.channelName);
  Log.initialize(channel);
  context.subscriptions.push(channel);

  const host = new UsageHost(context);
  context.subscriptions.push(host);

  context.subscriptions.push(
    vscode.commands.registerCommand('openrouterUsage.showPanel', () => host.showPanel()),
    vscode.commands.registerCommand('openrouterUsage.refresh', () => host.refresh(true)),
    vscode.commands.registerCommand('openrouterUsage.copySummary', () => host.copySummary()),
    vscode.commands.registerCommand('openrouterUsage.setApiKey', () => host.setApiKey()),
    vscode.commands.registerCommand('openrouterUsage.clearApiKey', () => host.clearApiKey()),
    vscode.commands.registerCommand('openrouterUsage.openSettings', () => host.openSettings()),
    vscode.commands.registerCommand('openrouterUsage.openDashboard', () => host.openDashboard()),
  );

  void host.start();
}

export function deactivate(): void {
  Log.dispose();
}
