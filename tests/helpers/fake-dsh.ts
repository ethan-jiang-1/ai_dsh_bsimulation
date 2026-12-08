import fs from 'node:fs'
import path from 'node:path'

/**
 * The smallest DSH stand-in the deployment tests need: version, profile
 * creation, and `plugin add`. It copies the real pack so packIdentity/doctor
 * exercise the actual surface without requiring a built host in every test.
 */
export function makeFakeDsh(root: string, pack: string): string {
  const file = path.join(root, 'dsh.mjs')
  const version = (JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8')) as { version?: string }).version
  const source = `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2);
if (args.includes('--version')) { process.stdout.write(${JSON.stringify(version)} + '\\n'); process.exit(0); }
const home = process.env.DSH_HOME;
if (!home) { console.error('fake dsh: DSH_HOME unset'); process.exit(2); }
const p = args.indexOf('--profile');
const profile = p >= 0 ? args[p + 1] : 'bizsim';
const dir = path.join(home, 'profiles', profile);
const manifestFile = path.join(dir, 'package.json');
const read = () => JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const write = (value) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(manifestFile, JSON.stringify(value, null, 2)); };
if (args.includes('--from-default-profile')) {
  write({ name: 'dsh-profile-' + profile, private: true, dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } } });
  const patch = path.join(dir, 'cordis.patch.yml');
  if (!fs.existsSync(patch)) fs.writeFileSync(patch, '[]\\n');
  process.exit(0);
}
if (args[0] === 'plugin' && args.includes('add')) {
  const spec = args[args.indexOf('add') + 1];
  const manifest = read();
  manifest.dependencies = { ...(manifest.dependencies ?? {}), 'dsh-bizsim-pack': spec };
  manifest.dsh.profile.bundles = [...(manifest.dsh.profile.bundles ?? []), 'dsh-bizsim-pack'];
  write(manifest);
  const installed = path.join(dir, 'node_modules', 'dsh-bizsim-pack');
  fs.rmSync(installed, { recursive: true, force: true });
  fs.cpSync(${JSON.stringify(pack)}, installed, { recursive: true });
  const bin = path.join(dir, 'node_modules', '.bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'bsim'), '#!/bin/sh\\nexit 0\\n', { mode: 0o755 });
  process.exit(0);
}
process.exit(0);
`
  fs.writeFileSync(file, source, 'utf8')
  fs.chmodSync(file, 0o755)
  return file
}
