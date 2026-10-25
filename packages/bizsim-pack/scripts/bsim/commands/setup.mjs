import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, optionalText } from '../args.mjs';
import {
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  currentPack,
  dshInvocation,
  dshVersion,
  inside,
  isGlobalHome,
  profileDir,
  readJson,
  resolveHome,
  runDsh,
  setupPath,
} from '../env.mjs';

function numberFlag(flags, name, fallback) {
  if (flags[name] === undefined) return fallback;
  const value = Number(flags[name]);
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`--${name} must be a TCP port`);
  return value;
}


function documentsDirectoryOf(patch) {
  const match = patch.match(/^\s*documentsDirectory:\s*(.+?)\s*$/m);
  if (!match) return null;
  const raw = match[1].replace(/\s+#.*$/, '').trim();
  return raw.replace(/^['"]|['"]$/g, '');
}

/** Confine DSH's first-use workspace to this home, unless the user set a row. */
function ensureWorkspaceDocuments(home, profile) {
  const docs = path.join(home, 'workspace-documents');
  fs.mkdirSync(docs, { recursive: true });
  const patchFile = path.join(profileDir(home, profile), 'cordis.patch.yml');
  let patch = fs.existsSync(patchFile) ? fs.readFileSync(patchFile, 'utf8') : '';
  if (/^- id:\s*workspace-controller\b/m.test(patch)) {
    const configured = documentsDirectoryOf(patch);
    return { path: configured ? path.resolve(configured) : docs, added: false, configured: Boolean(configured) };
  }
  patch = patch.replace(/^\s*\[\]\s*$/m, '');
  patch = `${patch.trimEnd()}\n\n- id: workspace-controller\n  name: '@deepseek-ai/dsh-api-workspace-controller'\n  config:\n    documentsDirectory: ${JSON.stringify(docs)}\n`;
  fs.mkdirSync(path.dirname(patchFile), { recursive: true });
  fs.writeFileSync(patchFile, patch, 'utf8');
  return { path: docs, added: true, configured: true };
}
function ensureWebProfile(invocation, home, profile, env) {
  const manifestFile = path.join(profileDir(home, profile), 'package.json');
  if (!fs.existsSync(manifestFile)) {
    runDsh(invocation, ['--profile', profile, '--from-default-profile', 'web', '--dump-config'], { env });
    return;
  }
  const manifest = readJson(manifestFile);
  const bundles = manifest?.dsh?.profile?.bundles ?? [];
  if (!bundles.includes('@deepseek-ai/dsh-web-app')) {
    throw new Error(`profile ${profile} exists without @deepseek-ai/dsh-web-app; create a web profile or install that bundle first`);
  }
}

export const setup = {
  usage: 'bsim setup --home <dir> [--profile <name>] [--data <dir>] [--port <n>] [--dsh <path>] [--link] [--allow-global] [--json]',
  async run({ flags }) {
    allowFlags(flags, ['home', 'profile', 'data', 'port', 'dsh', 'link', 'allow-global', 'json']);
    const home = resolveHome(flags);
    if (isGlobalHome(home) && flags['allow-global'] !== true) {
      throw new Error('refusing to write the global DSH home; pass --allow-global only if this home is the intended target');
    }
    const pack = currentPack();
    if (inside(pack.root, home)) throw new Error(`home ${home} is inside the pack; choose a directory outside ${pack.root}`);
    const profile = optionalText(flags, 'profile', DEFAULT_PROFILE);
    const data = path.resolve(optionalText(flags, 'data', path.join(home, 'cases')));
    if (inside(pack.root, data)) throw new Error(`case root ${data} is inside the pack; case data must stay outside ${pack.root}`);
    const port = numberFlag(flags, 'port', DEFAULT_PORT);
    const invocation = dshInvocation(flags);
    const version = dshVersion(invocation);
    if (!version) throw new Error('dsh not found; install DSH or pass --dsh <path> (or set DSH_BIN)');

    fs.mkdirSync(home, { recursive: true });
    fs.mkdirSync(data, { recursive: true });
    const env = { ...process.env, DSH_HOME: home, BSIM_CASES: data };
    ensureWebProfile(invocation, home, profile, env);
    const spec = flags.link === true ? `link:${pack.root}` : `file:${pack.root}`;
    runDsh(invocation, ['plugin', '--profile', profile, 'add', spec], { env });
    const installed = path.join(profileDir(home, profile), 'node_modules', 'dsh-bizsim-pack', 'package.json');
    if (!fs.existsSync(installed)) throw new Error(`install finished but ${installed} is missing`);
    const workspaceDocuments = ensureWorkspaceDocuments(home, profile).path;
    const binDir = path.join(profileDir(home, profile), 'node_modules', '.bin');

    const record = {
      schema: 1,
      home,
      profile,
      casesRoot: data,
      port,
      installSpec: spec,
      pack: pack.identity,
      dsh: invocation.file,
      binDir,
      workspaceDocuments,
      installedAt: new Date().toISOString(),
      allowGlobal: flags['allow-global'] === true,
    };
    fs.mkdirSync(path.dirname(setupPath(home)), { recursive: true });
    fs.writeFileSync(setupPath(home), `${JSON.stringify(record, null, 2)}\n`, 'utf8');

    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify(record, null, 2)}\n`);
      return 0;
    }
    process.stdout.write([
      `setup: ${home}`,
      `profile: ${profile}`,
      `pack: ${pack.identity.name}@${pack.identity.version}`,
      `cases: ${data}`,
      '',
      `export DSH_HOME=${home}`,
      `export BSIM_CASES=${data}`,
      `export PATH=${binDir}:$PATH`,
      `workspace documents: ${workspaceDocuments}`,
      `${invocation.file} --profile ${profile} --port ${port} --no-open`,
      `bsim init ${data}/case-<slug> --bp <bp> --type quick_review`,
      `bsim doctor --home ${home} --profile ${profile}`,
      '',
    ].join('\n'));
    return 0;
  },
};
