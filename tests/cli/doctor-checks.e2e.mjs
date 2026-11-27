import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from '../helpers/paths.mjs';
import { bsim } from '../helpers/run.mjs';

function tmp() {
  return tempDir('bsim-doctor-');
}

function homeWithRecord() {
  const root = tmp();
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'project');
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true });
  const digest = crypto.createHash('sha256').update(home).digest('hex');
  const record = {
    schema: 2,
    profiles: {
      bizsim: {
        home,
        profile: 'bizsim',
        installSpec: 'dsh-bizsim-pack@0.5.6',
        port: 3132,
        workspace: { path: workspace },
        profileMode: 'shared',
        workspaceConfined: false,
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest },
      },
    },
  };
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), `${JSON.stringify(record)}\n`);
  return { root, home, workspace };
}

test('doctor checks .credentials.yaml owner-only permissions and no longer claims mode or confinement', () => {
  const { root, home, workspace } = homeWithRecord();
  const credFile = path.join(home, '.credentials.yaml');
  const secret = 'sk-secret-must-never-appear-in-doctor';

  // 1. Absent .credentials.yaml -> PASS credentials, and neither mode nor confinement is claimed
  const absentRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home });
  const absentPayload = JSON.parse(absentRes.stdout);
  const absentById = new Map(absentPayload.checks.map((check) => [check.id, check]));
  assert.equal(absentById.has('mode'), false, 'doctor must no longer emit retired mode check');
  assert.equal(absentById.has('confinement'), false, 'doctor must no longer claim workspace confinement');
  assert.equal(absentById.get('credentials')?.ok, true, 'absent .credentials.yaml must pass');

  // 2. Symlinked .credentials.yaml -> FAIL credentials without reading or leaking target
  const outsideSecret = path.join(root, 'outside-secret.yaml');
  fs.writeFileSync(outsideSecret, `version: 1\nrefs:\n  DEEPSEEK_API_KEY: ${secret}\n`, { mode: 0o600 });
  fs.symlinkSync(outsideSecret, credFile);
  const symlinkRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home });
  const symlinkById = new Map(JSON.parse(symlinkRes.stdout).checks.map((check) => [check.id, check]));
  assert.equal(symlinkById.get('credentials')?.ok, false, 'symlinked .credentials.yaml must fail');
  assert.match(String(symlinkById.get('credentials')?.detail ?? ''), /symlink|regular file/i);
  assert.equal(symlinkRes.stdout.includes(secret), false);
  fs.unlinkSync(credFile);

  // 3. Over-permissive 0644 .credentials.yaml on POSIX -> FAIL credentials naming chmod 600
  fs.writeFileSync(credFile, `version: 1\nrefs:\n  DEEPSEEK_API_KEY: ${secret}\n`, { mode: 0o644 });
  fs.chmodSync(credFile, 0o644);
  if (process.platform !== 'win32') {
    const worldRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home });
    const worldById = new Map(JSON.parse(worldRes.stdout).checks.map((check) => [check.id, check]));
    assert.equal(worldById.get('credentials')?.ok, false, '0644 .credentials.yaml must fail on POSIX');
    assert.match(String(worldById.get('credentials')?.detail ?? ''), /chmod 600/);
    assert.equal(worldRes.stdout.includes(secret), false);
  }

  // 4. Owner-only 0600 .credentials.yaml -> PASS credentials without reading secret contents
  fs.chmodSync(credFile, 0o600);
  const ownerRes = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home });
  const ownerById = new Map(JSON.parse(ownerRes.stdout).checks.map((check) => [check.id, check]));
  assert.equal(ownerById.get('credentials')?.ok, true, '0600 .credentials.yaml must pass');
  if (process.platform !== 'win32') {
    assert.match(String(ownerById.get('credentials')?.detail ?? ''), /0o600/);
  }
  assert.equal(ownerRes.stdout.includes(secret), false);
});
