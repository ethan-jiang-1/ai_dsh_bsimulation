#!/usr/bin/env node
/**
 * Reproduce a bug card's red→green proof.
 *
 *   node tools/backlog/prove-red.mjs <card-id> [--json] [--keep]
 *
 * The card's `## 红绿证据` carries a reverse `diff` of the fix and its
 * `- 永久回归: <file> :: <title>` names the test. This command:
 *   1. requires the touched code paths to be clean and committed at HEAD;
 *   2. creates a throwaway worktree at HEAD;
 *   3. applies the reverse patch and runs the named test — it MUST fail;
 *   4. removes the worktree and runs the same test on the clean tree — it MUST pass.
 *
 * It is the reviewer's check, not a writer: nothing in the main tree changes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../../checks/gates/lib.mjs';
import { permanentRegression, readCard, redGreenEvidence } from './card.mjs';

function run(command, args, cwd) {
  // A test runner sets NODE_TEST_CONTEXT for its children; a nested
  // `node --test` refuses to run files when it is forwarded. The probe's child
  // is an independent test process, so it must start without that context.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env });
  return {
    status: result.status ?? -1,
    out: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim(),
  };
}

function runTest(root, file, title) {
  return run(process.execPath, ['--test', '--test-name-pattern', title, file], root);
}

function patchPaths(patch) {
  const paths = new Set();
  for (const line of String(patch).split('\n')) {
    const match = line.match(/^(?:---|\+\+\+)\s+(?:[ab]\/)?(.+?)\s*$/);
    if (!match) continue;
    const value = match[1].trim();
    if (value === '/dev/null' || value === '') continue;
    paths.add(value);
  }
  return [...paths];
}

function firstFailure(out) {
  return out.split('\n').find((line) => line.startsWith('not ok'))?.trim() ?? '';
}

export function proveRed(root, id, { keep = false } = {}) {
  const card = readCard(root, id);
  if (!card) throw new Error(`card not found: ${id}`);
  if (card.pool !== 'bugs') throw new Error(`${id} is not a bug card`);
  if (!['已落修', '已修'].includes(card.header.status)) {
    throw new Error(`${id} is ${card.header.status}; prove-red runs on 已落修/已修`);
  }
  const regression = permanentRegression(card.text);
  if (!regression) throw new Error(`${id}: 修好判据 needs - 永久回归: <file> :: <title>`);
  if (regression.direct) throw new Error(`${id}: 永久回归 must name a test, not direct:`);
  if (!fs.existsSync(path.join(root, regression.file))) {
    throw new Error(`${id}: permanent regression file does not exist: ${regression.file}`);
  }
  const evidence = redGreenEvidence(card.text);
  if (!evidence) throw new Error(`${id}: missing ## 红绿证据`);
  if (!evidence.patch) throw new Error(`${id}: 红绿证据 needs a fenced diff reverse patch`);
  if (!/^---\s/m.test(evidence.patch) || !/^\+\+\+\s/m.test(evidence.patch)) {
    throw new Error(`${id}: the reverse patch needs ---/+++ headers`);
  }

  const touched = patchPaths(evidence.patch);
  if (touched.length === 0) throw new Error(`${id}: the reverse patch names no files`);
  for (const file of touched) {
    const status = run('git', ['status', '--porcelain', '--untracked-files=no', '--', file], root);
    if (status.status !== 0) throw new Error(`${id}: git status failed for ${file}: ${status.out}`);
    if (status.out.trim() !== '') {
      throw new Error(`${id}: ${file} has uncommitted changes; commit the fix before prove-red`);
    }
  }

  const tmpRoot = path.join(root, 'runtime', 'tmp');
  fs.mkdirSync(tmpRoot, { recursive: true });
  const worktree = fs.mkdtempSync(path.join(tmpRoot, 'prove-red-'));
  fs.rmSync(worktree, { recursive: true, force: true });
  const patchFile = path.join(tmpRoot, `prove-red-${process.pid}.patch`);
  fs.writeFileSync(patchFile, `${evidence.patch}\n`, 'utf8');
  let red = null;
  try {
    const added = run('git', ['worktree', 'add', '--detach', worktree, 'HEAD'], root);
    if (added.status !== 0) throw new Error(`${id}: git worktree add failed: ${added.out}`);
    const modules = path.join(root, 'node_modules');
    if (fs.existsSync(modules) && !fs.existsSync(path.join(worktree, 'node_modules'))) {
      fs.symlinkSync(modules, path.join(worktree, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    }
    const checked = run('git', ['apply', '--check', patchFile], worktree);
    if (checked.status !== 0) {
      throw new Error(`${id}: the reverse patch does not apply to HEAD: ${checked.out}`);
    }
    const applied = run('git', ['apply', patchFile], worktree);
    if (applied.status !== 0) throw new Error(`${id}: git apply failed: ${applied.out}`);
    red = runTest(worktree, regression.file, regression.title);
    if (red.status === 0) {
      throw new Error(`${id}: the named test passed with the reverse patch applied; it does not bite`);
    }
    if (!red.out.includes('not ok') || !red.out.includes(regression.title)) {
      throw new Error(`${id}: the failure does not name the permanent regression "${regression.title}": ${red.out}`);
    }
  } finally {
    if (!keep) {
      run('git', ['worktree', 'remove', '--force', worktree], root);
      fs.rmSync(worktree, { recursive: true, force: true });
      run('git', ['worktree', 'prune'], root);
      fs.rmSync(patchFile, { force: true });
    }
  }

  const green = runTest(root, regression.file, regression.title);
  if (green.status !== 0) {
    throw new Error(`${id}: the named test is not green on the clean tree: ${green.out}`);
  }
  return {
    ok: true,
    card: id,
    test: { file: regression.file, title: regression.title },
    red: { status: red.status, first: firstFailure(red.out) },
    green: { status: green.status },
    ...(keep ? { worktree } : {}),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const id = args.find((arg) => !arg.startsWith('--'));
  if (!id) {
    process.stderr.write('usage: node tools/backlog/prove-red.mjs <card-id> [--json] [--keep]\n');
    process.exit(2);
  }
  try {
    const result = proveRed(repoRoot(), id, {
      keep: args.includes('--keep'),
    });
    if (args.includes('--json')) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      process.stdout.write(`prove-red ${id}: RED (${result.red.first || 'named test failed'})\n`);
      process.stdout.write(`prove-red ${id}: GREEN (${result.test.file} :: ${result.test.title})\n`);
      if (result.worktree) process.stdout.write(`prove-red ${id}: worktree ${result.worktree}\n`);
    }
  } catch (error) {
    process.stderr.write(`prove-red: ${error.message}\n`);
    process.exitCode = 2;
  }
}
