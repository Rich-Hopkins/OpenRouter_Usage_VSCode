// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import type * as vscode from 'vscode';

/** Writes diagnostics to a dedicated Output channel. Never throws. */
export class Log {
  static readonly channelName = 'OpenRouter Key Usage';

  private static channel: vscode.OutputChannel | undefined;

  static initialize(channel: vscode.OutputChannel): void {
    Log.channel = channel;
  }

  static write(message: string): void {
    try {
      const stamp = new Date().toISOString().slice(11, 19);
      Log.channel?.appendLine(stamp + '  ' + message);
    } catch {
      // Logging must never take the extension down.
    }
  }

  static error(context: string, error: unknown): void {
    const detail =
      error instanceof Error
        ? error.stack ?? error.name + ': ' + error.message
        : String(error);
    Log.write(context + ': ' + detail);
  }

  static dispose(): void {
    try {
      Log.channel?.dispose();
    } catch {
      // Ignore.
    }
    Log.channel = undefined;
  }
}
