import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, optionalText } from '../args.mjs';
import { assertWorkspace } from '../workspace.mjs';
import { packIdentity } from '../../../src/lib/pack-id.mjs';
import { appendRows, findBlockRow, hasBlockRow, hasPatchContent } from '../profile-patch.mjs';
import {
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  currentPack,
  defaultCasesRoot,
  dshInvocation,
  dshVersion,
  expandHome,
  inside,
  isGlobalHome,
  profileDir,
  readJson,
  readSetup,
  resolveHome,
  runDsh,
  writeSetup,
} from '../env.mjs';

const SHIPPED_WEB_PROFILES = new Set(['web']);
const RESERVED_PROFILES = new Set(['desktop']);

function numberFlag(flags, name, fallback) {
  if (flags[name] === undefined) return fallback;
  const value = Number(flags[name]);
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`--${name} must be a TCP port`);
  return value;
}

function ensureDirectory(dir, label, mode = 0o700) {
  let stat = null;
  try {
    stat = fs.statSync(dir);
  } catch {
    // Missing is fine; mkdir below creates it.
  }
  if (stat && !stat.isDirectory()) throw new Error(`${label} ${dir} exists but is not a directory`);
  if (!stat) {
    fs.mkdirSync(dir, { recursive: true, mode });
    fs.chmodSync(dir, mode);
  }
}

function writeAtomic(file, text, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`);
  try {
    fs.writeFileSync(tmp, text, { encoding: 'utf8', mode });
    fs.renameSync(tmp, file);
    fs.chmodSync(file, mode);
  } finally {
    if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
  }
}

function patchFile(home, profile) {
  return path.join(profileDir(home, profile), 'cordis.patch.yml');
}

function readPatch(home, profile) {
  const file = patchFile(home, profile);
  return { file, text: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '' };
}

function writePatch(file, text) {
  const mode = fs.existsSync(file) ? fs.statSync(file).mode & 0o777 : 0o644;
  writeAtomic(file, text, mode);
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

function commandOf(invocation, args) {
  return [invocation.file, ...invocation.args, ...args].map(shellQuote).join(' ');
}

function parseProfileMode(value) {
  if (value === undefined) return 'auto';
  if (typeof value !== 'string' || !['auto', 'dedicated', 'shared'].includes(value)) {
    throw new Error('--profile-mode must be auto, dedicated, or shared');
  }
  return value;
}

function profileBundles(manifest) {
  const bundles = manifest?.dsh?.profile?.bundles;
  if (!Array.isArray(bundles)) throw new Error('profile manifest has no dsh.profile.bundles array');
  return bundles;
}

/** Create or verify a web profile; returns whether this run created it. */
function ensureWebProfile(invocation, home, profile, env) {
  const manifestFile = path.join(profileDir(home, profile), 'package.json');
  if (!fs.existsSync(manifestFile)) {
    if (RESERVED_PROFILES.has(profile)) {
      throw new Error(`profile ${profile} is reserved by the DSH application; choose a custom profile`);
    }
    if (SHIPPED_WEB_PROFILES.has(profile)) {
      runDsh(invocation, ['--profile', profile, '--dump-config'], { env });
    } else {
      runDsh(invocation, ['--profile', profile, '--from-default-profile', 'web', '--dump-config'], { env });
    }
    if (!fs.existsSync(manifestFile)) throw new Error(`profile ${profile} was not created by DSH`);
    return { created: true, manifest: readJson(manifestFile) };
  }
  const manifest = readJson(manifestFile);
  if (!profileBundles(manifest).includes('@deepseek-ai/dsh-web-app')) {
    throw new Error(`profile ${profile} exists without @deepseek-ai/dsh-web-app; create a web profile or install that bundle first`);
  }
  return { created: false, manifest };
}

function detectProfileMode({ requested, existingSetup, profile, manifest, patch }) {
  if (requested !== 'auto') return requested;
  if (existingSetup?.profileMode === 'dedicated' || existingSetup?.profileMode === 'shared') {
    return existingSetup.profileMode;
  }
  const bundles = profileBundles(manifest).filter((name) => ![
    '@deepseek-ai/dsh-base',
    '@deepseek-ai/dsh-web-app',
    'dsh-bizsim-pack',
  ].includes(name));
  // A 0.1.2 setup record has no profileMode but owns the workspace row. Treat
  // that profile as dedicated so rerunning setup can restore the defaults that
  // moved out of the bundle in 0.1.3.
  if (!existingSetup?.profileMode && existingSetup?.profile === profile
    && bundles.length === 0 && hasBlockRow(patch, 'workspace-controller')) {
    return 'dedicated';
  }
  return bundles.length === 0 && !hasPatchContent(patch) ? 'dedicated' : 'shared';
}

/**
 * Resolve the effective workspace-controller row. The row must be a block
 * entry with an absolute documentsDirectory; an existing row is never
 * duplicated, and an unusable row fails instead of becoming a false "confined".
 */
function ensureWorkspaceDocuments(home, profile, mode, confineRequested) {
  const docs = path.join(home, 'workspace-documents');
  const { file, text } = readPatch(home, profile);
  const row = findBlockRow(text, 'workspace-controller');
  if (row.unsupported) throw new Error(`unsupported profile patch: ${row.unsupported}`);

  if (row.found) {
    if (row.disabled) {
      throw new Error('the workspace-controller row is disabled; enable it or remove it before bsim setup');
    }
    if (!row.documentsDirectory) {
      throw new Error('the workspace-controller row has no documentsDirectory; add one or remove the row before bsim setup');
    }
    const expanded = expandHome(row.documentsDirectory);
    if (!path.isAbsolute(expanded)) {
      throw new Error(`the workspace-controller documentsDirectory must be absolute: ${row.documentsDirectory}`);
    }
    const configured = path.resolve(expanded);
    const confined = inside(docs, configured);
    if ((mode === 'dedicated' || confineRequested) && !confined) {
      throw new Error(`the workspace-controller documentsDirectory must be under ${docs} in dedicated mode`);
    }
    if (mode === 'dedicated' || confineRequested) ensureDirectory(docs, 'workspace documents');
    return { path: configured, confined, added: false, mode };
  }

  if (mode === 'shared' && !confineRequested) {
    return { path: docs, confined: false, added: false, mode };
  }

  ensureDirectory(docs, 'workspace documents');
  const updated = appendRows(text, `- id: workspace-controller
  name: '@deepseek-ai/dsh-api-workspace-controller'
  config:
    documentsDirectory: ${JSON.stringify(docs)}`);
  writePatch(file, updated);

  const verify = findBlockRow(updated, 'workspace-controller');
  if (verify.unsupported || !verify.found || verify.disabled
    || path.resolve(expandHome(verify.documentsDirectory ?? '')) !== docs) {
    throw new Error('setup wrote the workspace-controller row but it is not effective');
  }
  return { path: docs, confined: true, added: true, mode };
}

/** Dedicated profiles get BizSim's default preset and language; shared ones do not. */
function ensureDedicatedDefaults(home, profile, mode) {
  if (mode !== 'dedicated') return;
  const { file, text } = readPatch(home, profile);
  const rows = [];
  if (!hasBlockRow(text, 'agent-preset-registry')) {
    rows.push(`- id: agent-preset-registry
  name: '@deepseek-ai/dsh-agent-preset-registry'
  config:
    default: lead`);
  }
  if (!hasBlockRow(text, 'locale')) {
    rows.push(`- id: locale
  name: '@deepseek-ai/dsh-client-locale'
  config:
    preference: zh`);
  }
  if (rows.length === 0) return;
  writePatch(file, appendRows(text, rows.join('\n\n')));
}

export const setup = {
  usage: 'bsim setup --home <dir> [--profile <name>] [--profile-mode auto|dedicated|shared] [--workspace <dir>] [--port <n>] [--dsh <path>] [--from-tarball <tgz>] [--link] [--confine-workspace] [--allow-global] [--json]',
  async run({ flags }) {
    allowFlags(flags, ['home', 'profile', 'profile-mode', 'workspace', 'create', 'data', 'port', 'dsh', 'link', 'from-tarball', 'allow-global', 'confine-workspace', 'json']);
    const requestedMode = parseProfileMode(flags['profile-mode']);
    const home = resolveHome(flags);
    if (isGlobalHome(home) && flags['allow-global'] !== true) {
      throw new Error('refusing to write the global DSH home; pass --allow-global only if this home is the intended target');
    }
    const pack = currentPack();
    if (inside(pack.root, home)) throw new Error(`home ${home} is inside the pack; choose a directory outside ${pack.root}`);
    const profile = optionalText(flags, 'profile', DEFAULT_PROFILE);
    profileDir(home, profile);
    if (RESERVED_PROFILES.has(profile)) {
      throw new Error(`profile ${profile} is reserved by the DSH application; choose a custom profile`);
    }
    const existing = readSetup(home, profile);
    const envWorkspace = (process.env.BSIM_WORKSPACE || '').trim();
    const requestedWorkspace = flags.workspace !== undefined
      ? flags.workspace
      : (envWorkspace !== '' ? envWorkspace : (existing?.workspace?.path ?? null));
    let wsTarget = null;
    if (requestedWorkspace !== null && requestedWorkspace !== undefined) {
      if (typeof requestedWorkspace !== 'string' || requestedWorkspace.trim() === '') throw new Error('missing --workspace <dir>');
      const candidate = path.resolve(expandHome(requestedWorkspace));
      if (flags.create === true && !fs.existsSync(candidate)) fs.mkdirSync(candidate, { recursive: true, mode: 0o700 });
      wsTarget = assertWorkspace(candidate, { packRoot: pack.root, home });
    }
    const envCases = (process.env.BSIM_CASES || '').trim();
    const legacyData = flags.data !== undefined
      ? path.resolve(String(flags.data))
      : (envCases !== '' ? path.resolve(envCases) : (existing?.casesRoot ? path.resolve(existing.casesRoot) : null));
    if (legacyData && flags.data !== undefined) process.stderr.write('bsim: --data is deprecated; runs now live under <workspace>/runs (0.3.0 removes --data)\n');
    const data = legacyData ?? (wsTarget ? null : path.resolve(defaultCasesRoot(home)));
    if (data && inside(pack.root, data)) throw new Error(`case root ${data} is inside the pack; case data must stay outside ${pack.root}`);
    const profileRoot = profileDir(home, profile);
    for (const [label, guarded] of [
      ['target profile', profileRoot],
      ['profiles tree', path.join(home, 'profiles')],
      ['session state', path.join(home, 'sessions')],
      ['workspace documents', path.join(home, 'workspace-documents')],
      ['deployment metadata', path.join(home, 'bizsim')],
    ]) {
      if (data && inside(guarded, data)) throw new Error(`case root ${data} is inside the ${label}; choose a directory outside it`);
    }
    if (data && path.resolve(data) === path.resolve(home)) throw new Error('case root must not be the home itself');
    if (data && inside(data, home)) throw new Error(`home ${home} is inside the case root ${data}; choose a separate directory`);
    if (flags['from-tarball'] === true) throw new Error('missing --from-tarball <tgz>');
    const tarball = flags['from-tarball'] === undefined ? null : path.resolve(String(flags['from-tarball']));
    if (tarball && flags.link === true) throw new Error('--from-tarball and --link cannot be combined');
    if (tarball && (!fs.existsSync(tarball) || !fs.statSync(tarball).isFile())) {
      throw new Error(`tarball not found: ${tarball}`);
    }
    if (flags['confine-workspace'] !== undefined && flags['confine-workspace'] !== true) {
      throw new Error('--confine-workspace takes no value');
    }
    const port = numberFlag(flags, 'port', DEFAULT_PORT);
    const invocation = dshInvocation(flags);
    const version = dshVersion(invocation);
    if (!version) throw new Error('dsh not found; install DSH or pass --dsh <path> (or set DSH_BIN)');

    ensureDirectory(home, 'home');
    if (data) ensureDirectory(data, 'case root');
    const env = { ...process.env, DSH_HOME: home, ...(wsTarget ? { BSIM_WORKSPACE: wsTarget } : {}), ...(data ? { BSIM_CASES: data } : {}) };
    const { manifest } = ensureWebProfile(invocation, home, profile, env);
    const bundles = profileBundles(manifest);
    if (bundles.includes('@deepseek-ai/dsh-experimental-agent-team-profile')) {
      throw new Error('the profile also selects @deepseek-ai/dsh-experimental-agent-team-profile; remove one Agent Teams layer before setup');
    }

    const patchBefore = readPatch(home, profile).text;
    if (hasBlockRow(patchBefore, 'bizsim-hitl-answerer') && !bundles.includes('dsh-bizsim-pack')) {
      throw new Error('the profile already has a bizsim-hitl-answerer row; remove it or install into a clean profile');
    }
    const mode = detectProfileMode({
      requested: requestedMode,
      existingSetup: existing,
      profile,
      manifest,
      patch: patchBefore,
    });
    const workspace = ensureWorkspaceDocuments(home, profile, mode, flags['confine-workspace'] === true);
    ensureDedicatedDefaults(home, profile, mode);

    const spec = tarball ? `file:${tarball}` : flags.link === true ? `link:${pack.root}` : `file:${pack.root}`;
    runDsh(invocation, ['plugin', '--profile', profile, 'add', spec], { env });
    const installedRoot = path.join(profileDir(home, profile), 'node_modules', 'dsh-bizsim-pack');
    const installed = path.join(installedRoot, 'package.json');
    if (!fs.existsSync(installed)) throw new Error(`install finished but ${installed} is missing`);
    const installedIdentity = packIdentity(installedRoot);
    if (installedIdentity.name !== 'dsh-bizsim-pack') {
      throw new Error(`install finished but the installed package is ${installedIdentity.name}, not dsh-bizsim-pack`);
    }

    const verifiedRow = findBlockRow(readPatch(home, profile).text, 'workspace-controller');
    if (verifiedRow.unsupported) throw new Error(`unsupported profile patch after install: ${verifiedRow.unsupported}`);
    if (workspace.confined && (!verifiedRow.found || verifiedRow.disabled
      || path.resolve(expandHome(verifiedRow.documentsDirectory ?? '')) !== workspace.path)) {
      throw new Error('workspace-controller row changed during install; refusing to record a false confinement');
    }

    const binDir = path.join(profileDir(home, profile), 'node_modules', '.bin');
    const record = {
      schema: 1,
      home,
      profile,
      profileMode: mode,
      workspaceConfined: workspace.confined,
      ...(data ? { casesRoot: data } : {}),
      ...(wsTarget ? { workspace: { path: wsTarget } } : {}),
      port,
      installSpec: spec,
      pack: installedIdentity,
      dsh: invocation.file,
      dshArgs: invocation.args,
      dshCommand: commandOf(invocation, ['--profile', profile, '--port', String(port), '--no-open']),
      binDir,
      workspaceDocuments: workspace.path,
      installedAt: new Date().toISOString(),
      allowGlobal: flags['allow-global'] === true,
    };
    writeSetup(home, record);

    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify(record, null, 2)}\n`);
      return 0;
    }
    const confinement = workspace.confined ? `confined: ${workspace.path}` : `not confined (${mode} profile)`;
    process.stdout.write([
      `setup: ${home}`,
      `profile: ${profile} (${mode})`,
      `pack: ${installedIdentity.name}@${installedIdentity.version}`,
      `workspace: ${wsTarget ?? '(none)'}`,
      `cases: ${data ?? '(none)'}`,
      `workspace documents: ${confinement}`,
      '',
      `export DSH_HOME=${shellQuote(home)}`,
      ...(data ? [`export BSIM_CASES=${shellQuote(data)}`] : []),
      ...(wsTarget ? [`export BSIM_WORKSPACE=${shellQuote(wsTarget)}`] : []),
      `export PATH=${shellQuote(binDir)}:$PATH`,
      record.dshCommand,
      ...(data ? [`bsim init ${shellQuote(path.join(data, 'case-<slug>'))} --bp <bp> --type quick_review`] : []),
      ...(wsTarget ? [`bsim init --workspace ${shellQuote(wsTarget)} --bp <bp> --type quick_review`] : []),
      `bsim doctor --home ${shellQuote(home)} --profile ${shellQuote(profile)}`,
      '',
    ].join('\n'));
    return 0;
  },
};
