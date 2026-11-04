import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const CLI = path.join('packages', 'bizsim-pack', 'scripts', 'bsim', 'cli.mjs');

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-case-create-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function bsim(args, env = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: '', ...env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function bpFile(base) {
  const bp = path.join(base, 'bp.md');
  fs.writeFileSync(bp, '# bp\n');
  return bp;
}

function snapshot(dir) {
  const out = {};
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const stat = fs.lstatSync(full);
    if (stat.isDirectory()) out[name] = snapshot(full);
    else out[name] = { size: stat.size, mtimeMs: stat.mtimeMs, text: fs.readFileSync(full, 'utf8') };
  }
  return out;
}

test('init refuses an invalid slug before it creates a run set', () => {
  const base = tmp();
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const bp = bpFile(base);

  const result = bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'BAD_SLUG']);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /slug must match/);
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'a rejected init must not create the run set');
});

test('init refuses bad input without touching an existing run set', () => {
  const base = tmp();
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const bp = bpFile(base);
  assert.equal(bsim(['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'first']).status, 0);

  const runs = path.join(ws, 'runs');
  const before = snapshot(runs);

  const rejected = [
    ['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'BAD_SLUG'],
    ['init', '--workspace', ws, '--bp', path.join(base, 'nope.md'), '--type', 'quick_review'],
    ['init', '--workspace', ws, '--bp', bp, '--type', 'unsupported'],
    ['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'first'],
  ];
  for (const args of rejected) {
    assert.notEqual(bsim(args).status, 0, `expected a refusal: ${args.join(' ')}`);
  }
  assert.deepEqual(snapshot(runs), before, 'a rejected init must not write in an existing run set');
});

test('two concurrent init calls for one slug leave exactly one case', async () => {
  const base = tmp();
  const ws = path.join(base, 'project');
  fs.mkdirSync(ws);
  const bp = bpFile(base);
  const args = ['init', '--workspace', ws, '--bp', bp, '--type', 'quick_review', '--slug', 'race'];

  const runOnce = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], {
      env: { ...process.env, DSH_HOME: '' },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stderr }));
  });

  const results = await Promise.all([runOnce(), runOnce()]);
  const winners = results.filter((result) => result.code === 0);
  assert.equal(winners.length, 1, `expected one winner, got ${JSON.stringify(results)}`);

  const runs = path.join(ws, 'runs');
  const cases = fs.readdirSync(runs).filter((name) => name.startsWith('case-'));
  assert.deepEqual(cases, ['case-race'], 'the loser must not leave a second case directory');
  const state = JSON.parse(fs.readFileSync(path.join(runs, 'case-race', 'state.json'), 'utf8'));
  assert.equal(state.run_id, 'case-race');
  assert.equal(state.phase, 'intake');
});
