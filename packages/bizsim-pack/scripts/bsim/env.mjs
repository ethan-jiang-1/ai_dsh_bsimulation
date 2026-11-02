import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { packRoot } from '../../src/lib/paths.mjs';
import { packIdentity } from '../../src/lib/pack-id.mjs';

export const DEFAULT_PROFILE = 'bizsim';
/** The home directory that holds the per-profile deployment registry. */
export const SETUP_DIR = 'bizsim';
export const DEFAULT_PORT = 3132;

export function resolveHome(flags = {}) {
  if (flags.home !== undefined && (typeof flags.home !== 'string' || flags.home.trim() === '')) {
    throw new Error('missing --home <dir>');
  }
  // Match @deepseek-ai/dsh-home-paths: blank values are unset, not the cwd.
  const env = [process.env.BSIM_HOME, process.env.DSH_HOME]
    .find((value) => typeof value === 'string' && value.trim() !== '');
  const value = flags.home ?? env ?? path.join(os.homedir(), '.dsh');
  return path.resolve(expandHome(value));
}

/** Expand the same narrow tilde forms DSH accepts; leave other values alone. */
export function expandHome(value) {
  if (value === '~') return os.homedir();
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(os.homedir(), value.slice(2));
  return value;
}

/**
 * Resolve symlinks before path containment checks. macOS exposes `/tmp` as
 * `/private/tmp`; comparing the two spellings without realpath lets a target
 * "inside the pack" look outside it (and the reverse).
 */
function canonicalPath(value) {
  let absolute = path.resolve(value);
  const missing = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(absolute);
      return missing.length > 0 ? path.join(real, ...missing) : real;
    } catch {
      const parent = path.dirname(absolute);
      if (parent === absolute) return path.resolve(value);
      missing.unshift(path.basename(absolute));
      absolute = parent;
    }
  }
}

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

export function setupPath(home) {
  return path.join(home, SETUP_DIR, 'setup.json');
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

function validateSetupRecord(home, value, file) {
  const invalid = (detail) => new Error(`invalid setup.json at ${file}: ${detail}`);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('expected an object');
  for (const key of ['home', 'profile', 'installSpec']) {
    if (typeof value[key] !== 'string' || value[key].trim() === '') throw invalid(`missing ${key}`);
  }
  for (const key of ['workspaceDocuments', 'binDir', 'cli']) {
    if (value[key] !== undefined && (typeof value[key] !== 'string' || value[key].trim() === '')) {
      throw invalid(`${key} must be a non-empty string when present`);
    }
  }
  if (value.casesRoot !== undefined && (typeof value.casesRoot !== 'string' || value.casesRoot.trim() === '')) {
    throw invalid('casesRoot must be a non-empty string when present');
  }
  if (value.workspace !== undefined) {
    if (!value.workspace || typeof value.workspace !== 'object' || Array.isArray(value.workspace)) throw invalid('workspace must be an object');
    if (typeof value.workspace.path !== 'string' || value.workspace.path.trim() === '') throw invalid('workspace.path must be a non-empty string');
  }
  if (!Number.isInteger(value.port) || value.port < 1 || value.port > 65535) {
    throw invalid('port must be an integer between 1 and 65535');
  }
  if (!value.pack || typeof value.pack !== 'object' || Array.isArray(value.pack)) throw invalid('missing pack');
  if (typeof value.pack.name !== 'string' || typeof value.pack.version !== 'string' || !/^[a-f0-9]{64}$/.test(String(value.pack.digest ?? ''))) {
    throw invalid('pack must name, version, and digest the installed package');
  }
  if (value.profileMode !== undefined && !['dedicated', 'shared', 'legacy'].includes(value.profileMode)) {
    throw invalid('profileMode must be dedicated, shared, or legacy');
  }
  if (value.workspaceConfined !== undefined && typeof value.workspaceConfined !== 'boolean') {
    throw invalid('workspaceConfined must be a boolean');
  }
  if (value.dshArgs !== undefined && (!Array.isArray(value.dshArgs) || value.dshArgs.some((arg) => typeof arg !== 'string'))) {
    throw invalid('dshArgs must be an array of strings');
  }
  return value;
}

/**
 * Read the setup file as a registry. Schema 1 is the old one-record file; it
 * is accepted as one profile entry so a deployment can upgrade on the next
 * write without a forced migration.
 */
export function readSetupRegistry(home) {
  const file = setupPath(home);
  if (!fs.existsSync(file)) return null;
  const invalid = (detail) => new Error(`invalid setup.json at ${file}: ${detail}`);
  let value;
  try {
    value = readJson(file);
  } catch (error) {
    throw invalid(error.message);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('expected an object');
  if (value.schema === 1) {
    const record = validateSetupRecord(home, value, file);
    return { schema: 1, file, record };
  }
  if (value.schema !== 2) throw invalid(`unsupported schema ${JSON.stringify(value.schema)}`);
  if (!value.profiles || typeof value.profiles !== 'object' || Array.isArray(value.profiles)) {
    throw invalid('schema 2 needs a profiles object');
  }
  const profiles = {};
  for (const [name, record] of Object.entries(value.profiles)) {
    if (typeof name !== 'string' || name === '' || name.includes('/') || name.includes('\\')) {
      throw invalid(`invalid profile key ${JSON.stringify(name)}`);
    }
    if (record && (record.profile === undefined || record.profile === name)) {
      profiles[name] = { ...validateSetupRecord(home, { ...record, profile: name }, file), profile: name };
    } else {
      throw invalid(`profile ${name} record does not name that profile`);
    }
  }
  return { schema: 2, file, profiles };
}

/** Every profile entry, schema 1 included, as `{profile, record}` rows. */
export function setupProfiles(home) {
  const registry = readSetupRegistry(home);
  if (!registry) return [];
  if (registry.schema === 1) return [{ profile: registry.record.profile, record: registry.record }];
  return Object.entries(registry.profiles)
    .map(([profile, record]) => ({ profile, record }))
    .sort((a, b) => a.profile.localeCompare(b.profile));
}

/**
 * The selected profile's record. Without a profile, a single entry is
 * unambiguous and the default profile wins over a multi-entry registry; a
 * caller that needs to reject ambiguity uses `setupProfiles`/`resolveSetupProfile`.
 */
export function readSetup(home, profile) {
  const entries = setupProfiles(home);
  if (entries.length === 0) return null;
  if (profile) return entries.find((entry) => entry.profile === profile)?.record ?? null;
  if (entries.length === 1) return entries[0].record;
  return entries.find((entry) => entry.profile === DEFAULT_PROFILE)?.record ?? null;
}

/** The profile a command should use when none was passed explicitly. */
export function resolveSetupProfile(home, requested) {
  if (requested) return requested;
  const entries = setupProfiles(home);
  if (entries.length === 1) return entries[0].profile;
  if (entries.some((entry) => entry.profile === DEFAULT_PROFILE)) return DEFAULT_PROFILE;
  return DEFAULT_PROFILE;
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
export function profilePatchFile(home, profile = DEFAULT_PROFILE) {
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
