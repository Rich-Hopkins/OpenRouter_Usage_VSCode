// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

/** Storage for the API key on this machine. */
export interface SecretStore {
  read(): Promise<string | null>;
  write(key: string): Promise<void>;
  clear(): Promise<void>;
}

/** Shortens an API key for display so it can be recognised but not reused. */
export function maskKey(key: string | null | undefined): string {
  if (key === null || key === undefined || key === '') {
    return '****';
  }

  if (key.length <= 8) {
    return '…' + key.slice(Math.max(0, key.length - 4));
  }

  return key.slice(0, 8) + '…' + key.slice(key.length - 4);
}

/** Where the API key came from. */
export enum KeySource {
  None = 'none',
  Stored = 'stored',
  Environment = 'environment',
}

/** The key the extension will use, and where it came from. */
export class KeyResolution {
  readonly key: string | null;
  readonly source: KeySource;

  constructor(key: string | null, source: KeySource) {
    this.key = key;
    this.source = source;
  }

  get isConfigured(): boolean {
    return this.key !== null && this.key.trim() !== '';
  }

  get displayText(): string {
    switch (this.source) {
      case KeySource.Stored:
        return maskKey(this.key);
      case KeySource.Environment:
        return 'env: ' + maskKey(this.key);
      default:
        return '(none)';
    }
  }
}

export const ENVIRONMENT_VARIABLE_NAME = 'OPENROUTER_API_KEY';

/**
 * Resolves the API key, preferring the encrypted secret store over the environment variable.
 */
export class KeyResolver {
  constructor(
    private readonly store: SecretStore,
    private readonly environment: (name: string) => string | undefined,
    private readonly useEnvironment: boolean,
  ) {}

  async resolve(): Promise<KeyResolution> {
    const stored = await this.tryReadStore();
    if (stored !== null && stored.trim() !== '') {
      return new KeyResolution(stored.trim(), KeySource.Stored);
    }

    if (this.useEnvironment) {
      const fromEnvironment = this.environment(ENVIRONMENT_VARIABLE_NAME);
      if (fromEnvironment !== undefined && fromEnvironment.trim() !== '') {
        return new KeyResolution(fromEnvironment.trim(), KeySource.Environment);
      }
    }

    return new KeyResolution(null, KeySource.None);
  }

  private async tryReadStore(): Promise<string | null> {
    try {
      return await this.store.read();
    } catch {
      return null;
    }
  }
}
