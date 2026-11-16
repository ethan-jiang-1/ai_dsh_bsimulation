import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../../helpers/run.mjs';

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const bash = (args, options = {}) => spawnSync('bash', args, { encoding: 'utf8', timeout: 60000, ...options });

function has(command) {
  const result = bash(['-c', `command -v ${command}`]);
  return result.status === 0 && String(result.stdout).trim() !== '';
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = (port) => {
      if (port > 3162) {
        reject(new Error('no free dev port between 3132 and 3162'));
        return;
      }
      const server = net.createServer();
      server.once('error', () => probe(port + 1));
      server.listen(port, '127.0.0.1', () => server.close(() => resolve(port)));
    };
    probe(3132);
  });
}

/**
 * A fresh clone has no `vendor/dsh/apps/web/dist` and no built CLI. The only
 * supported dev fallback is an installed `dsh` passed with `--dsh-bin`. This
 * fixture copies the two scripts into a temp root, supplies a fake installed
 * `dsh`, and proves the wrapper's check/start/verify/stop path end to end.
 */
function freshRoot() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-fresh-gui-'));
  fs.mkdirSync(path.join(temp, 'tools/dev'), { recursive: true });
  fs.mkdirSync(path.join(temp, 'vendor/dsh/apps/cli/src'), { recursive: true });
  fs.mkdirSync(path.join(temp, 'packages/bizsim-pack'), { recursive: true });
  fs.mkdirSync(path.join(temp, 'project'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'tools/dev/gui.sh'), path.join(temp, 'tools/dev/gui.sh'));
  fs.copyFileSync(path.join(ROOT, 'tools/dev/env.sh'), path.join(temp, 'tools/dev/env.sh'));
  fs.chmodSync(path.join(temp, 'tools/dev/gui.sh'), 0o755);
  fs.writeFileSync(path.join(temp, 'vendor/dsh/apps/cli/src/bin.ts'), '// fresh-clone placeholder\n');
  fs.writeFileSync(path.join(temp, 'packages/bizsim-pack/package.json'), '{"name":"dsh-bizsim-pack"}\n');
  const fake = path.join(temp, 'fake-dsh.mjs');
  fs.writeFileSync(fake, `#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const args = process.argv.slice(2);
const home = process.env.DSH_HOME;
if (!home) throw new Error('DSH_HOME is required');
const profile = path.join(home, 'profiles/bizsim');
const pack = process.env.BSIM_TEST_PACK;
if (!pack) throw new Error('BSIM_TEST_PACK is required');

function ensureProfile() {
  fs.mkdirSync(path.join(profile, 'node_modules'), { recursive: true });
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    name: 'bizsim',
    dsh: { profile: { bundles: ['dsh-bizsim-pack'] } },
  }, null, 2));
  const link = path.join(profile, 'node_modules/dsh-bizsim-pack');
  if (fs.existsSync(link)) fs.rmSync(link, { recursive: true, force: true });
  fs.symlinkSync(pack, link, 'dir');
}

if (args.includes('--from-default-profile')) {
  ensureProfile();
  process.exit(0);
}
if (args.includes('plugin') && args.includes('add')) {
  ensureProfile();
  process.exit(0);
}
if (args.includes('--port')) {
  const port = Number(args[args.indexOf('--port') + 1]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('bad port');
  const server = http.createServer((req, res) => {
    const url = String(req.url || '/').split('?')[0];
    if (url === '/bizsim/workspace') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ workspace: process.env.BSIM_WORKSPACE || process.cwd() }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><title>fake dsh</title>');
  });
  server.listen(port, '127.0.0.1', () => {
    process.stdout.write('http://127.0.0.1:' + port + '/?token=fake-token\\n');
  });
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
  process.on('SIGINT', () => server.close(() => process.exit(0)));
} else {
  ensureProfile();
}
`);
  fs.chmodSync(fake, 0o755);
  return { temp, fake };
}

test('tools/dev/gui.sh has a fresh-clone external-dsh fallback', (t) => {
  const script = read('tools/dev/gui.sh');
  assert.match(script, /--dsh-bin/);
  assert.match(script, /--check/);
  assert.match(script, /WEB_DIST/);
  assert.match(script, /cli_mode=external/);
  const syntax = bash(['-n', path.join(ROOT, 'tools/dev/gui.sh')]);
  if (syntax.error?.code === 'ENOENT') {
    t.skip('bash is not available on this host');
    return;
  }
  assert.equal(syntax.status, 0, syntax.stderr);
});

test('the fresh-clone fallback is documented', () => {
  const guide = read('docs/guides/63-dev-environment.md');
  assert.match(guide, /--dsh-bin/);
  assert.match(guide, /--check/);
  assert.match(guide, /fresh clone/i);
  assert.match(guide, /vendor\/dsh\/apps\/web\/dist\/index\.html/);
  assert.match(read('tools/dev/README.md'), /--dsh-bin/);
  assert.match(read('AGENTS.md'), /--dsh-bin/);
});

test('the full gate has the same installed-DSH fallback as the dev GUI', () => {
  const source = read('checks/release/profile-smoke.mjs');
  assert.match(source, /DSH_BIN/);
  assert.match(source, /vendor\/dsh\/apps\/web\/dist\/index\.html/);
  assert.match(source, /pnpm vendor:build/);
  assert.match(read('docs/guides/63-dev-environment.md'), /DSH_BIN="\$\(type -P dsh\)" pnpm verify/);
});

test('a fresh clone can check, start and verify through an installed dsh', async (t) => {
  if (process.platform === 'win32' || !has('bash') || !has('curl') || !has('pnpm')) {
    t.skip('needs bash, curl and pnpm');
    return;
  }
  const { temp, fake } = freshRoot();
  const pack = path.join(temp, 'packages/bizsim-pack');
  const port = await freePort();
  const env = { ...process.env, BSIM_TEST_PACK: pack };
  try {
    const check = bash([path.join(temp, 'tools/dev/gui.sh'), '--check', '--dsh-bin', fake], { cwd: temp, env });
    assert.equal(check.status, 0, check.stderr || check.stdout);
    assert.match(`${check.stdout}${check.stderr}`, /launch: ready/);

    const start = bash([
      path.join(temp, 'tools/dev/gui.sh'),
      '--dsh-bin', fake,
      '--workspace', path.join(temp, 'project'),
      '--port', String(port),
      '--no-reuse',
      '--verify',
    ], { cwd: temp, env });
    assert.equal(start.status, 0, start.stderr || start.stdout);
    assert.match(`${start.stdout}${start.stderr}`, /verify: page 200; \/bizsim\/workspace ok/);

    const stop = bash([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env });
    assert.equal(stop.status, 0, stop.stderr || stop.stdout);
  } finally {
    bash([path.join(temp, 'tools/dev/gui.sh'), '--stop'], { cwd: temp, env });
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
