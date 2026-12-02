// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only

// Cuts a release: verifies the tree, builds the VSIX, tags the commit, and
// publishes a GitHub release with the VSIX attached.
//
//   node scripts/release.js            # build, tag, and publish
//   node scripts/release.js --dry-run  # build and report, change nothing
//
// The version comes from package.json; bump it with `npm version patch` first.

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

const root = path.join(__dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const tag = `v${version}`;
const vsix = `OpenRouter_Usage_VSCode-${version}.vsix`;

// Run the build steps directly rather than through npm, which is a .cmd shim
// on Windows and needs a shell to spawn.
const buildSteps = [
  ['esbuild.js', '--production'],
  [path.join('scripts', 'package.js')],
];

function fail(message) {
  console.error(`\nrelease: ${message}`);
  process.exit(1);
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) {
    fail(`could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')} exited with code ${result.status}`);
  }
}

function capture(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8' });
  if (result.error) {
    fail(`could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`${command} ${args.join(' ')} failed: ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

function preflight() {
  if (capture('git', ['status', '--porcelain'])) {
    fail('working tree is dirty; commit or stash your changes first');
  }

  const branch = capture('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch !== 'master') {
    fail(`releases are cut from master, but HEAD is on "${branch}"`);
  }

  if (capture('git', ['tag', '--list', tag])) {
    fail(`tag ${tag} already exists`);
  }

  const releases = capture('gh', ['release', 'list', '--limit', '100']);
  const published = releases.split('\n').some((line) => line.split('\t')[0] === tag);
  if (published) {
    fail(`GitHub release ${tag} already exists`);
  }
}

function main() {
  console.log(`release: preparing ${tag}${dryRun ? ' (dry run)' : ''}`);
  preflight();

  for (const [script, ...args] of buildSteps) {
    run(process.execPath, [script, ...args]);
  }

  if (!fs.existsSync(path.join(root, vsix))) {
    fail(`expected ${vsix} to be built, but it is missing`);
  }

  if (dryRun) {
    console.log(`\nrelease: dry run complete. Would tag ${tag} and publish ${vsix}.`);
    return;
  }

  run('git', ['tag', '-a', tag, '-m', `Release ${tag}`]);
  run('git', ['push', 'origin', 'HEAD', '--follow-tags']);
  run('gh', ['release', 'create', tag, vsix, '--title', tag, '--generate-notes']);

  console.log(`\nrelease: published ${tag} with ${vsix}`);
}

main();
