import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../../helpers/run.mjs';

const gui = (args, env = {}) => spawnSync('bash', ['tools/dev/gui.sh', ...args], {
  cwd: ROOT,
  encoding: 'utf8',
  timeout: 60000,
  env: { ...process.env, ...env },
});

const probeDir = (mode) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gui-probe-'));
  fs.chmodSync(dir, mode);
  return dir;
};

test('an unknown permission mode is rejected before any launch', () => {
  const result = gui(['check', '--permission-mode', 'bogus']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--permission-mode must be read-only\|workspace-write\|danger-full-access\|auto-approval/);
});

test('the effective mode is printed, and the flag wins over the local file', () => {
  const result = gui(['check', '--permission-mode', 'workspace-write']);
  assert.match(result.stdout, /permission: workspace-write/);
  assert.ok(fs.existsSync(path.join(ROOT, 'tools/dev/gui.sh')));
});

test('the launcher documents the flag, the local file, and the four modes', () => {
  const result = gui(['--help']);
  assert.match(result.stdout, /--permission-mode/);
  assert.match(result.stdout, /runtime\/dev-permission-mode/);
  assert.match(result.stdout, /danger-full-access/);
});

test('the persisted mode file lives under the gitignored runtime tree', () => {
  const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.match(ignore, /^runtime\/\*$/m, 'runtime/ must stay ignored');
  assert.match(ignore, /^!runtime\/harness-home\/$/m, 'the tracked dev-home markers stay explicit');
});

test('the dev launcher defaults workspace to runtime/default-bsim-workspace instead of repo root', () => {
  const help = gui(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /runtime\/default-bsim-workspace/);
  const script = fs.readFileSync(path.join(ROOT, 'tools/dev/gui.sh'), 'utf8');
  assert.match(script, /workspace="\$ROOT\/runtime\/default-bsim-workspace"/);
});

test('a confined caller is named instead of being reported as the requested mode', () => {
  const dir = probeDir(0o500);
  try {
    const result = gui(['check', '--permission-mode', 'danger-full-access'], { BSIM_GUI_PROBE_DIR: dir });
    assert.match(result.stdout, /permission: danger-full-access/);
    assert.match(result.stdout, /permission-effective: caller-sandbox/,
      'the caller cannot write outside its own sandbox, so the host will inherit that reach');
  } finally {
    fs.chmodSync(dir, 0o700);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a caller that can write outside its workspace reports the mode as delivered', () => {
  const dir = probeDir(0o700);
  try {
    const result = gui(['check', '--permission-mode', 'danger-full-access'], { BSIM_GUI_PROBE_DIR: dir });
    assert.match(result.stdout, /permission: danger-full-access/);
    assert.doesNotMatch(result.stdout, /permission-effective: caller-sandbox/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
