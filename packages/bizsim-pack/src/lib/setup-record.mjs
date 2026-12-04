import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** The default deployment profile name; a pack constant, not a user setting. */
export const DEFAULT_PROFILE = 'bizsim';
/** The home directory that holds the per-profile deployment registry. */
export const SETUP_DIR = 'bizsim';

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
export function expandHome(value, homedir = os.homedir()) {
  if (value === '~') return homedir;
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(homedir, value.slice(2));
  return value;
}

export function setupPath(home) {
  return path.join(home, SETUP_DIR, 'setup.json');
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function validateSetupRecord(value, file) {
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
    const record = validateSetupRecord(value, file);
    return { schema: 1, file, record };
  }
  if (value.schema !== 2) throw invalid(`unsupported schema ${JSON.stringify(value.schema)}`);
  if (!value.profiles || typeof value.profiles !== 'object' || Array.isArray(value.profiles)) {
    throw invalid('schema 2 needs a profiles object');
  }
  const profiles = Object.create(null);
  for (const [name, record] of Object.entries(value.profiles)) {
    if (typeof name !== 'string' || name === '' || name.includes('/') || name.includes('\\')) {
      throw invalid(`invalid profile key ${JSON.stringify(name)}`);
    }
    if (record && (record.profile === undefined || record.profile === name)) {
      profiles[name] = { ...validateSetupRecord({ ...record, profile: name }, file), profile: name };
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
