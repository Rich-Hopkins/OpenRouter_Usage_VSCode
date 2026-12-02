// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import * as vscode from 'vscode';
import { Log } from '../services/log';
import type { PanelModel } from './panelModel';

export type PanelAction = 'refresh' | 'copy' | 'settings' | 'dashboard';

/** The detail panel shown when the status bar item is clicked. */
export class UsagePanel {
  private static current: UsagePanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly disposables: vscode.Disposable[] = [];
  private model: PanelModel | undefined;
  private busy = false;
  private disposed = false;

  private constructor(
    panel: vscode.WebviewPanel,
    private readonly onAction: (action: PanelAction) => void,
  ) {
    this.panel = panel;
    this.panel.webview.html = renderHtml();

    this.panel.webview.onDidReceiveMessage(
      (message: { type?: string; action?: string }) => {
        if (message?.type === 'action' && typeof message.action === 'string') {
          this.onAction(message.action as PanelAction);
        }
      },
      undefined,
      this.disposables,
    );

    this.panel.onDidDispose(() => this.dispose(), undefined, this.disposables);
  }

  static show(
    extensionUri: vscode.Uri,
    onAction: (action: PanelAction) => void,
  ): UsagePanel {
    if (UsagePanel.current !== undefined) {
      UsagePanel.current.panel.reveal(undefined, true);
      return UsagePanel.current;
    }

    const panel = vscode.window.createWebviewPanel(
      'openrouterUsage',
      'OpenRouter Key Usage',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [extensionUri],
      },
    );

    UsagePanel.current = new UsagePanel(panel, onAction);
    return UsagePanel.current;
  }

  static get isOpen(): boolean {
    return UsagePanel.current !== undefined;
  }

  update(model: PanelModel): void {
    this.model = model;
    this.post({ type: 'render', model });
  }

  setBusy(busy: boolean): void {
    this.busy = busy;
    this.post({ type: 'busy', busy });
  }

  showCopied(): void {
    this.post({ type: 'copied' });
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;

    if (UsagePanel.current === this) {
      UsagePanel.current = undefined;
    }

    for (const disposable of this.disposables) {
      try {
        disposable.dispose();
      } catch (error) {
        Log.error('Disposing the usage panel failed', error);
      }
    }

    try {
      this.panel.dispose();
    } catch (error) {
      Log.error('Disposing the usage panel failed', error);
    }
  }

  /** Registers a callback for when the panel closes. */
  onDidDispose(callback: () => void): void {
    this.panel.onDidDispose(callback, undefined, this.disposables);
  }

  /** Posts to the webview, tolerating a panel that has already been closed. */
  private post(message: unknown): void {
    if (this.disposed) {
      return;
    }

    try {
      void this.panel.webview.postMessage(message);
    } catch (error) {
      Log.error('Posting to the usage panel failed', error);
    }
  }

  get isBusy(): boolean {
    return this.busy;
  }

  get currentModel(): PanelModel | undefined {
    return this.model;
  }
}

function renderHtml(): string {
  const nonce = createNonce();
  const csp = [
    "default-src 'none'",
    "style-src 'nonce-" + nonce + "'",
    "script-src 'nonce-" + nonce + "'",
  ].join('; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>OpenRouter Key Usage</title>
<style nonce="${nonce}">
  :root {
    --accent-warning: ${'#E8A33D'};
    --accent-error: ${'#E05252'};
  }
  body {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--vscode-foreground);
    background: transparent;
    padding: 0;
    margin: 0;
  }
  .panel {
    padding: 12px;
    box-sizing: border-box;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .title { font-weight: 600; }
  .muted { opacity: 0.7; }
  .sub { margin-top: 2px; }
  .progress {
    position: relative;
    height: 8px;
    margin-top: 10px;
  }
  .track {
    position: absolute;
    left: 0; right: 0; bottom: 0;
    height: 1px;
    background: var(--vscode-foreground);
    opacity: 0.45;
  }
  .fill {
    position: absolute;
    left: 0; bottom: 1px;
    height: 7px;
    background: var(--vscode-progressBar-background, var(--vscode-focusBorder));
  }
  .fill.warning { background: var(--accent-warning); }
  .fill.error { background: var(--accent-error); }
  .tick {
    position: absolute;
    bottom: 1px;
    width: 1px;
    height: 7px;
    background: var(--vscode-foreground);
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(140px, max-content) 1fr;
    column-gap: 12px;
    row-gap: 2px;
    margin-top: 10px;
  }
  .grid .label { opacity: 0.7; }
  .grid .value { word-break: break-word; }
  hr {
    border: none;
    border-top: 1px solid var(--vscode-panel-border, var(--vscode-foreground));
    opacity: 0.35;
    margin: 10px 0;
  }
  .hidden { display: none !important; }
  .budget { margin-top: 2px; }
  .status { margin-top: 8px; opacity: 0.7; }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 14px;
  }
  button {
    font-family: inherit;
    font-size: inherit;
    color: var(--vscode-button-foreground);
    background: var(--vscode-button-background);
    border: 1px solid var(--vscode-button-border, transparent);
    border-radius: 2px;
    padding: 4px 10px;
    cursor: pointer;
    position: relative;
    min-width: 74px;
  }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  button.secondary {
    color: var(--vscode-button-secondaryForeground);
    background: var(--vscode-button-secondaryBackground);
  }
  button.secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
  .spinner {
    display: inline-block;
    width: 10px;
    height: 10px;
    border: 1.5px solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    vertical-align: -1px;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .label-text.busy { visibility: hidden; }
  .spinner.hidden { display: none; }
</style>
</head>
<body>
  <div class="panel">
    <div class="header">
      <span class="title">OpenRouter Key Usage</span>
      <span id="label" class="muted"></span>
    </div>
    <div id="resets" class="muted sub"></div>
    <div id="expires" class="muted sub"></div>

    <div id="progress" class="progress hidden">
      <div class="track"></div>
      <div id="fill" class="fill"></div>
      <div id="tick" class="tick hidden"></div>
    </div>

    <div class="grid">
      <span class="label">Limit</span><span id="limit" class="value"></span>
      <span class="label">Spent this period</span><span id="spent" class="value"></span>
      <span class="label">Remaining</span><span id="remaining" class="value"></span>
    </div>

    <hr id="sep1" />

    <div class="grid">
      <span class="label">Today / Week / Month</span><span id="periods" class="value"></span>
      <span class="label">Lifetime (this key)</span><span id="lifetime" class="value"></span>
      <span id="byokLabel" class="label">BYOK usage</span><span id="byok" class="value"></span>
      <span id="freeLabel" class="label">Free-model requests</span><span id="free" class="value"></span>
    </div>

    <hr id="sep2" />
    <div id="budget" class="budget"></div>
    <div id="status" class="status"></div>

    <div class="actions">
      <button id="refresh" title="Refresh now">
        <span id="refreshText" class="label-text">Refresh</span>
        <span id="refreshSpinner" class="spinner hidden"></span>
      </button>
      <button id="copy" class="secondary" title="Copy a plain-text summary">
        <span id="copyText" class="label-text">Copy summary</span>
        <span id="copyDone" class="label-text hidden">Copied</span>
      </button>
      <button id="settings" class="secondary" title="Open settings">Settings</button>
      <button id="dashboard" class="secondary" title="Open the OpenRouter dashboard">Dashboard</button>
    </div>
  </div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);

  function setText(id, text) {
    const element = $(id);
    if (element) { element.textContent = text || ''; }
  }

  function setVisible(id, visible) {
    const element = $(id);
    if (element) { element.classList.toggle('hidden', !visible); }
  }

  function render(model) {
    setText('label', model.label);
    setText('resets', model.resets);
    setVisible('resets', !!model.resets);
    setText('expires', model.expires);
    setVisible('expires', !!model.expires);

    setText('limit', model.limit);
    setText('spent', model.spent);
    setText('remaining', model.remaining);
    setText('periods', model.periods);
    setText('lifetime', model.lifetime);
    setText('byok', model.byok);
    setVisible('byokLabel', model.showByok);
    setVisible('byok', model.showByok);
    setText('free', model.free);
    setVisible('freeLabel', model.showFree);
    setVisible('free', model.showFree);

    setVisible('progress', model.showProgress);
    const fill = $('fill');
    if (fill) {
      fill.style.width = model.fillPercent + '%';
      fill.classList.toggle('warning', model.accent === 'warning');
      fill.classList.toggle('error', model.accent === 'error');
    }
    const tick = $('tick');
    if (tick) {
      if (model.tickPercent === null) {
        tick.classList.add('hidden');
      } else {
        tick.classList.remove('hidden');
        tick.style.left = 'calc(' + model.tickPercent + '% - 0.5px)';
      }
    }

    setText('budget', model.budget);
    setVisible('budget', model.showBudget);
    setText('status', model.status);
    setVisible('status', model.showStatus);
    setVisible('sep2', model.showBudget || model.showStatus);
  }

  function setBusy(busy) {
    const text = $('refreshText');
    const spinner = $('refreshSpinner');
    if (text) { text.classList.toggle('busy', busy); }
    if (spinner) { spinner.classList.toggle('hidden', !busy); }
  }

  function showCopied() {
    const text = $('copyText');
    const done = $('copyDone');
    if (text) { text.classList.add('hidden'); }
    if (done) { done.classList.remove('hidden'); }
    setTimeout(() => {
      if (text) { text.classList.remove('hidden'); }
      if (done) { done.classList.add('hidden'); }
    }, 1600);
  }

  $('refresh').addEventListener('click', () => vscode.postMessage({ type: 'action', action: 'refresh' }));
  $('copy').addEventListener('click', () => vscode.postMessage({ type: 'action', action: 'copy' }));
  $('settings').addEventListener('click', () => vscode.postMessage({ type: 'action', action: 'settings' }));
  $('dashboard').addEventListener('click', () => vscode.postMessage({ type: 'action', action: 'dashboard' }));

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message) { return; }
    if (message.type === 'render') { render(message.model); }
    else if (message.type === 'busy') { setBusy(message.busy); }
    else if (message.type === 'copied') { showCopied(); }
  });

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

function createNonce(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let text = '';
  for (let i = 0; i < 32; i++) {
    text += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return text;
}
