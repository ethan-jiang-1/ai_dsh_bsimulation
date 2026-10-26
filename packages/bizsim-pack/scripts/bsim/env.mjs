import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { packRoot } from '../../src/lib/paths.mjs';
import { packIdentity } from '../../src/lib/pack-id.mjs';

export const DEFAULT_PROFILE = 'bizsim';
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
  return path.join(home, 'bizsim', 'setup.json');
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function readSetup(home) {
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
  if (value.schema !== 1) throw invalid(`unsupported schema ${JSON.stringify(value.schema)}`);
  for (const key of ['home', 'profile', 'casesRoot', 'workspaceDocuments', 'binDir', 'installSpec']) {
    if (typeof value[key] !== 'string' || value[key].trim() === '') throw invalid(`missing ${key}`);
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
    return runDsh(invocation, ['--version'], { timeout: 30000 }).trim();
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
