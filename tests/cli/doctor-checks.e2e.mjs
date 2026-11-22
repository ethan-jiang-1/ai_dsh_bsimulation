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

function homeWith({ profileMode, workspaceConfined }) {
  const home = tmp();
  const workspace = path.join(home, 'project');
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
        profileMode,
        workspaceConfined,
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest },
      },
    },
  };
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), `${JSON.stringify(record)}\n`);
  return { home, workspace };
}

test('doctor names the profile mode and warns when a shared profile is unconfined', () => {
  const { home, workspace } = homeWith({ profileMode: 'shared', workspaceConfined: false });
  const result = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home });
  const payload = JSON.parse(result.stdout);
  const byId = new Map(payload.checks.map((check) => [check.id, check]));
  assert.ok(byId.has('mode'), 'doctor reports the recorded profile mode');
  assert.match(String(byId.get('mode').detail ?? ''), /shared/);
  assert.equal(byId.get('mode').ok, true, 'a recorded shared mode is not itself a failure');
  assert.ok(byId.has('confinement'), 'doctor reports workspace confinement');
  assert.equal(byId.get('confinement').level, 'warning', 'shared + unconfined is a WARN');
  assert.equal(byId.get('confinement').ok, false);
});

test('a dedicated profile has no confinement warning', () => {
  const { home, workspace } = homeWith({ profileMode: 'dedicated', workspaceConfined: true });
  const result = bsim(['doctor', '--workspace', workspace, '--no-port', '--json'], { DSH_HOME: home });
  const payload = JSON.parse(result.stdout);
  const confinement = payload.checks.find((check) => check.id === 'confinement');
  assert.ok(confinement, 'doctor always reports confinement');
  assert.equal(confinement.ok, true);
  assert.equal(confinement.level, 'warning', 'the check keeps its level vocabulary');
});

