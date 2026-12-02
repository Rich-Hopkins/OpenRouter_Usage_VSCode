// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

import type * as vscode from 'vscode';
import type { SecretStore } from './keyResolution';

const SECRET_KEY = 'openrouterUsage.apiKey';

/**
 * Stores the API key in VS Code's SecretStorage, which is backed by the OS keychain (DPAPI on
 * Windows, Keychain on macOS, libsecret on Linux). The key is never written in plain text.
 */
export class VsCodeSecretStore implements SecretStore {
  constructor(private readonly secrets: vscode.SecretStorage) {}

  async read(): Promise<string | null> {
    try {
      const value = await this.secrets.get(SECRET_KEY);
      return value === undefined || value.trim() === '' ? null : value;
    } catch {
      return null;
    }
  }

  async write(key: string): Promise<void> {
    if (key.trim() === '') {
      throw new Error('The key must not be blank.');
    }

    await this.secrets.store(SECRET_KEY, key.trim());
  }

  async clear(): Promise<void> {
    try {
      await this.secrets.delete(SECRET_KEY);
    } catch {
      // Nothing useful to do: the key simply stays in the keychain.
    }
  }
}
