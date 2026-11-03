import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { canonicalPath, packRoot } from '../../src/lib/paths.mjs';
import {
  DEFAULT_PROFILE,
  SETUP_DIR,
  expandHome,
  readSetup,
  readSetupRegistry,
  resolveHome,
  resolveSetupProfile,
  setupPath,
  setupProfiles,
} from '../../src/lib/setup-record.mjs';

export {
  DEFAULT_PROFILE,
  SETUP_DIR,
  expandHome,
  readSetup,
  readSetupRegistry,
  resolveHome,
  resolveSetupProfile,
  setupPath,
  setupProfiles,
};
import { packIdentity } from '../../src/lib/pack-id.mjs';

export const DEFAULT_PORT = 3132;
export function isGlobalHome(home) {
  return canonicalPath(home) === canonicalPath(path.join(os.homedir(), '.dsh'));
}

export function profileDir(home, profile = DEFAULT_PROFILE) {
  if (typeof profile !== 'string' || profile === '' || profile === '.' || profile === '..'
    || profile.includes('/') || profile.includes('\\') || profile === 'node_modules') {
    throw new Error(`invalid profile name: ${JSON.stringify(profile)}`);
  }
  return path.join(home, 'profiles', profile);
}
/**
 * The user-visible case root a new setup uses when nothing is configured. It
 * is a sibling of the DSH home, so `~/.dsh` gives `~/BizSim/cases`; a custom
 * home keeps its cases outside the home instead of putting deliverables inside
 * the disposable app state.
 */
export function defaultCasesRoot(home) {
  const resolved = path.resolve(home);
  const parent = path.dirname(resolved);
  if (parent === resolved) return path.join(os.homedir(), 'BizSim', 'cases');
  return path.join(parent, 'BizSim', 'cases');
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function writeSetupRegistry(home, registry) {
  const file = setupPath(home);
  const dir = path.dirname(file);
  if (fs.existsSync(dir) && fs.lstatSync(dir).isSymbolicLink()) {
    throw new Error(`refusing to write ${dir}: it is a symbolic link`);
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(dir, 0o700);
  } catch {
    /* an existing directory keeps its mode */
  }
  const tmp = path.join(dir, `.setup.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`);
  try {
    fs.writeFileSync(tmp, `${JSON.stringify(registry, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, file);
    fs.chmodSync(file, 0o600);
  } finally {
    if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
  }
}

/** Merge one profile record into the registry, upgrading schema 1 on write. */
export function writeSetup(home, record) {
  if (!record || typeof record !== 'object' || typeof record.profile !== 'string' || record.profile === '') {
    throw new Error('writeSetup needs a record with a profile');
  }
  const registry = readSetupRegistry(home);
  const profiles = registry
    ? (registry.schema === 1 ? { [registry.record.profile]: registry.record } : { ...registry.profiles })
    : {};
  const { schema, ...clean } = record;
  profiles[record.profile] = { ...clean, profile: record.profile };
  writeSetupRegistry(home, { schema: 2, profiles });
  return profiles[record.profile];
}

/** Remove one profile entry; `profile` omitted removes the whole registry. */
export function removeSetup(home, profile) {
  const file = setupPath(home);
  if (!fs.existsSync(file)) return { removed: [], file };
  const dir = path.dirname(file);
  if (fs.lstatSync(dir).isSymbolicLink()) throw new Error(`refusing to remove through a symbolic link: ${dir}`);
  if (!profile) {
    fs.rmSync(file, { force: true });
    try {
      if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch {
      /* another file keeps the directory */
    }
    return { removed: ['*'], file };
  }
  const registry = readSetupRegistry(home);
  if (!registry) return { removed: [], file };
  if (registry.schema === 1) {
    if (registry.record.profile !== profile) return { removed: [], file };
    fs.rmSync(file, { force: true });
    return { removed: [profile], file };
  }
  if (!registry.profiles[profile]) return { removed: [], file };
  const profiles = { ...registry.profiles };
  delete profiles[profile];
  if (Object.keys(profiles).length === 0) {
    fs.rmSync(file, { force: true });
    try {
      if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
    } catch {
      /* another file keeps the directory */
    }
  } else {
    writeSetupRegistry(home, { schema: 2, profiles });
  }
  return { removed: [profile], file };
}

/** The profile's user patch file. */
function profilePatchFile(home, profile = DEFAULT_PROFILE) {
  return path.join(profileDir(home, profile), 'cordis.patch.yml');
}

/** Read the profile patch as text; a missing file reads as empty. */
export function readProfilePatch(home, profile = DEFAULT_PROFILE) {
  const file = profilePatchFile(home, profile);
  return { file, text: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '' };
}

/** Replace the profile patch atomically, keeping its mode. */
export function writeProfilePatch(file, text) {
  const mode = fs.existsSync(file) ? fs.statSync(file).mode & 0o777 : 0o644;
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`);
  try {
    fs.writeFileSync(tmp, text, { encoding: 'utf8', mode });
    fs.renameSync(tmp, file);
    fs.chmodSync(file, mode);
  } finally {
    if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
  }
}

export function profileManifest(home, profile = DEFAULT_PROFILE) {
  const file = path.join(profileDir(home, profile), 'package.json');
  if (!fs.existsSync(file)) return null;
  return readJson(file);
}

export function installedPackDir(home, profile = DEFAULT_PROFILE) {
  return path.join(profileDir(home, profile), 'node_modules', 'dsh-bizsim-pack');
}

export function currentPack() {
  return { root: packRoot(), identity: packIdentity() };
}

/** One executable + fixed args; a source CLI runs through Node. */
export function dshInvocation(flags = {}) {
  const raw = String(flags.dsh ?? process.env.DSH_BIN ?? 'dsh');
  if (raw.endsWith('.ts')) return { file: process.execPath, args: ['--import', 'tsx/esm', raw] };
  if (raw.endsWith('.mjs') || raw.endsWith('.js')) return { file: process.execPath, args: [raw] };
  return { file: raw, args: [] };
}

export function runDsh(invocation, args, options = {}) {
  return execFileSync(invocation.file, [...invocation.args, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 180000,
    ...options,
  });
}

export function dshVersion(invocation) {
  try {
    return runDsh(invocation, ['--version'], { timeout: 90000 }).trim();
  } catch (error) {
    return null;
  }
}

export function inside(parent, child) {
  const rel = path.relative(canonicalPath(parent), canonicalPath(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function hostTag() {
  const file = path.join(packRoot(), '../../vendor/MANIFEST.json');
  try {
    return readJson(file).tag.replace(/^dsh-v/, '');
  } catch {
    return null;
  }
}

/**
 * The bundles the profile selects, or `null` when its manifest is missing or has
 * no `dsh.profile.bundles` array. Three commands used to read this themselves
 * (setup, doctor, and now start), which is how a check ends up on one install
 * path and not another.
 */
export function profileBundles(home, profile = DEFAULT_PROFILE) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(profileDir(home, profile), 'package.json'), 'utf8'));
    const bundles = manifest?.dsh?.profile?.bundles;
    return Array.isArray(bundles) ? bundles : null;
  } catch {
    return null;
  }
}

/** The official bundle that owns the same two Agent Teams rows this pack inserts. */
export const AGENT_TEAM_PROFILE_BUNDLE = '@deepseek-ai/dsh-experimental-agent-team-profile';

/**
 * True when both owners of the Agent Teams rows are selected. The two layers are
 * not interchangeable: the official bundle disables `tool-subagent*`, and this
 * pack's presets declare `tool-subagent` to reach panelists and validators, so a
 * profile that carries both would lose a tool face depending on layer order.
 * One-of-two is a refusal, not a warning.
 */
export function agentTeamOwnerConflict(bundles) {
  return Array.isArray(bundles)
    && bundles.includes('dsh-bizsim-pack')
    && bundles.includes(AGENT_TEAM_PROFILE_BUNDLE);
}
