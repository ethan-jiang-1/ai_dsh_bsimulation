import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { packRoot } from '../../src/lib/paths.mjs';
import { packIdentity } from '../../src/lib/pack-id.mjs';

export const DEFAULT_PROFILE = 'bizsim';
export const DEFAULT_PORT = 3132;

export function resolveHome(flags = {}) {
  const value = flags.home ?? process.env.BSIM_HOME ?? process.env.DSH_HOME ?? path.join(os.homedir(), '.dsh');
  return path.resolve(String(value));
}

export function isGlobalHome(home) {
  return path.resolve(home) === path.resolve(os.homedir(), '.dsh');
}

export function profileDir(home, profile = DEFAULT_PROFILE) {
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
  return readJson(file);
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
  const rel = path.relative(path.resolve(parent), path.resolve(child));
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
