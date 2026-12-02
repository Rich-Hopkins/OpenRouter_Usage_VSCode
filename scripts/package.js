// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

// Wraps `vsce package` so the VSIX is named after the project rather than the
// package `name` field, while still taking the version from package.json.

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { version } = require('../package.json');

const root = path.join(__dirname, '..');
const vscePackage = require.resolve('@vscode/vsce/package.json');
const vsce = path.join(path.dirname(vscePackage), require(vscePackage).bin.vsce);
const out = `OpenRouter_Usage_VSCode-${version}.vsix`;

const result = spawnSync(process.execPath, [vsce, 'package', '--out', out], {
  cwd: root,
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
