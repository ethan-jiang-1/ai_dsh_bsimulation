import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { assertCaseTarget, assertOutputOutsideCase, assertRealPath } from './paths.mjs';
import { packIdentity } from './pack-id.mjs';
import { readState } from './state.mjs';
import { readTar, writeTar } from './case-tar.mjs';

export const MANIFEST_NAME = 'manifest.json';
const MANIFEST_SCHEMA = 1;

const SKIP_NAMES = new Set(['.bsim.lock', '.git', 'node_modules', 'manifest.json']);
const SKIP_SUFFIX = ['.tmp', '.tar', '.tgz'];

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function collect(runDir, rel = '', options = {}) {
  const dir = path.join(runDir, rel);
  const entries = [];
  // bizsim-lint-allow no-raw-case-fs: raw tree walk rejects every symlink before Change 2/3 withExternalCaseOutput
  for (const name of fs.readdirSync(dir).sort()) {
    const childRel = rel ? `${rel}/${name}` : name;
    if (SKIP_NAMES.has(name) || SKIP_SUFFIX.some((suffix) => name.endsWith(suffix))) continue;
    if (options.noHistory && (childRel === 'history' || childRel.startsWith('history/'))) continue;
    const abs = path.join(runDir, childRel);
    // bizsim-lint-allow no-raw-case-fs: lstat rejects symlink entries before reading bytes
    const stat = fs.lstatSync(abs);
    if (stat.isSymbolicLink()) throw new Error(`refusing to export a symlink: ${childRel}`);
    if (stat.isDirectory()) {
      entries.push(...collect(runDir, childRel, options));
    } else if (stat.isFile()) {
      // bizsim-lint-allow no-raw-case-fs: reads raw bytes after lstat regular-file check
      entries.push({ path: childRel, data: fs.readFileSync(abs) });
    }
  }
  return entries;
}

function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new Error('manifest is not an object');
  if (manifest.schema !== MANIFEST_SCHEMA) throw new Error(`unsupported manifest schema: ${JSON.stringify(manifest.schema)}`);
  if (manifest.kind !== 'bizsim-case') throw new Error(`unexpected manifest kind: ${JSON.stringify(manifest.kind)}`);
  if (!manifest.case || typeof manifest.case.run_id !== 'string') throw new Error('manifest has no case.run_id');
  if (!Array.isArray(manifest.files)) throw new Error('manifest has no files array');
  for (const file of manifest.files) {
    if (!file || typeof file.path !== 'string' || !Number.isInteger(file.bytes) || !/^[a-f0-9]{64}$/.test(String(file.sha256))) {
      throw new Error('manifest has a malformed file row');
    }
  }
  return manifest;
}

/**
 * Export one case to a deterministic tar with a schema-1 manifest. The source
 * is read-only; the default output is a sibling `<case>.tar`.
 */
export function exportCase(runDir, { out = null, noHistory = false, force = false } = {}) {
  const source = path.resolve(runDir);
  const state = readState(source);
  const target = out ? path.resolve(out) : path.join(path.dirname(source), `${path.basename(source)}.tar`);
  // One writer, one rule, one owner: the case is input, never an output target.
  assertOutputOutsideCase(source, target, { label: 'export target' });
  // existsSync follows links, so a dangling symlink would slip through; lstat
  // unconditionally and treat ENOENT as absent.
  let targetStat = null;
  try {
    // bizsim-lint-allow no-raw-case-fs: external export tar target lstat before Change 2/3 withExternalCaseOutput
    targetStat = fs.lstatSync(target);
  } catch {
    targetStat = null;
  }
  if (targetStat?.isSymbolicLink()) throw new Error(`export target is a symlink: ${target}`);
  if (targetStat && !force) throw new Error(`export target exists: ${target}; pass --force to replace it`);
  const files = collect(source, '', { noHistory });
  const manifest = {
    schema: MANIFEST_SCHEMA,
    kind: 'bizsim-case',
    created_at: new Date().toISOString(),
    tool: (() => { const pack = packIdentity(); return `${pack.name}@${pack.version}`; })(),
    case: {
      run_id: state.run_id,
      run_schema_version: state.run_schema_version ?? null,
      run_type: state.run_type,
    },
    pack: state.agent_pack
      ? {
        name: state.agent_pack.name,
        version: state.agent_pack.version,
        digest: state.agent_pack.digest,
        behaviorDigest: state.agent_pack.behaviorDigest ?? null,
        assetsDigest: state.agent_pack.assetsDigest ?? null,
      }
      : null,
    files: files.map((file) => ({ path: file.path, bytes: file.data.length, sha256: sha256(file.data) })),
    excluded: ['session-log', ...[...SKIP_NAMES].sort(), ...SKIP_SUFFIX.map((suffix) => `*${suffix}`)],
  };
  const manifestData = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const entries = [{ path: MANIFEST_NAME, data: manifestData }, ...files];
  const file = writeTar(target, entries);
  return { out: file, manifest, entries: entries.length };
}

/** Read an exported archive, verify it, and create a new case directory. */
export function importCase(archiveFile, targetDir) {
  const target = path.resolve(targetDir);
  assertCaseTarget(target);
  // The import names its target parent: a symlinked parent may not silently
  // relocate the new case. Missing ancestors are created as real directories.
  assertRealPath(path.dirname(path.dirname(target)), target, { label: 'import target' });
  let targetStat = null;
  try {
    // bizsim-lint-allow no-raw-case-fs: checks import target emptiness before Change 2/3 withCaseMove
    targetStat = fs.lstatSync(target);
  } catch {
    targetStat = null;
  }
  if (targetStat) {
    if (!targetStat.isDirectory()) throw new Error(`import target is not a directory: ${target}`);
    // bizsim-lint-allow no-raw-case-fs: checks import target is empty
    if (fs.readdirSync(target).length > 0) throw new Error(`import target is not empty: ${target}`);
  }
  const entries = readTar(archiveFile);
  const manifestData = entries.get(MANIFEST_NAME);
  if (!manifestData) throw new Error(`archive has no ${MANIFEST_NAME}`);
  let manifest;
  try {
    manifest = validateManifest(JSON.parse(manifestData.toString('utf8')));
  } catch (error) {
    throw new Error(`invalid case manifest: ${error.message}`);
  }
  const listed = new Set();
  for (const file of manifest.files) {
    if (file.path === MANIFEST_NAME) throw new Error('manifest must not list itself');
    if (!entries.has(file.path)) throw new Error(`manifest names a missing file: ${file.path}`);
    const data = entries.get(file.path);
    if (data.length !== file.bytes) throw new Error(`file size mismatch: ${file.path}`);
    if (sha256(data) !== file.sha256) throw new Error(`file hash mismatch: ${file.path}`);
    listed.add(file.path);
  }
  for (const rel of entries.keys()) {
    if (rel !== MANIFEST_NAME && !listed.has(rel)) throw new Error(`archive contains an unlisted file: ${rel}`);
  }
  if (!entries.has('state.json') || !entries.has('RUN_RECORD.md')) {
    throw new Error('archive is not a case: state.json and RUN_RECORD.md are required');
  }
  let state;
  try {
    state = JSON.parse(entries.get('state.json').toString('utf8'));
  } catch (error) {
    throw new Error(`archive state.json is not valid JSON: ${error.message}`);
  }
  if (state.run_id !== manifest.case.run_id) {
    throw new Error(`manifest run id ${manifest.case.run_id} does not match state run id ${state.run_id}`);
  }
  // An imported case is a new identity in this home: the source session cannot be
  // resolved here, so the state carries no pointer to it — it is recorded in
  // `migrated_from`, the same shape migrate-case writes. Every other entry is
  // written from the verified archive byte for byte.
  const importedState = {
    ...state,
    session_id: null,
    migrated_from: {
      run_id: state.run_id,
      schema: state.run_schema_version ?? null,
      digest: state.agent_pack?.digest ?? null,
      session_id: state.session_id ?? null,
      at: new Date().toISOString(),
    },
  };
  const importedStateData = Buffer.from(`${JSON.stringify(importedState, null, 2)}\n`, 'utf8');
  const parent = path.dirname(target);
  // bizsim-lint-allow no-raw-case-fs: creates parent runs/ dir before staging import
  fs.mkdirSync(parent, { recursive: true });
  // bizsim-lint-allow no-raw-case-fs: creates isolated import staging dir before atomic rename
  const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(target)}.import-`));
  try {
    // bizsim-lint-allow no-raw-case-fs: sets 0700 mode on isolated import staging dir
    fs.chmodSync(staging, 0o700);
    for (const file of manifest.files) {
      const filePath = path.join(staging, file.path);
      // bizsim-lint-allow no-raw-case-fs: creates verified tar entry parent dir inside staging
      fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
      const mode = file.path === 'bin/bsim' ? 0o755 : 0o644;
      const data = file.path === 'state.json' ? importedStateData : entries.get(file.path);
      // bizsim-lint-allow no-raw-case-fs: writes verified tar entry bytes inside staging
      fs.writeFileSync(filePath, data, { mode });
    }
    if (targetStat) {
      // bizsim-lint-allow no-raw-case-fs: removes empty import target placeholder before atomic rename
      fs.rmdirSync(target);
    }
    // bizsim-lint-allow no-raw-case-fs: atomic commit of imported case bundle
    fs.renameSync(staging, target);
  } catch (error) {
    // bizsim-lint-allow no-raw-case-fs: cleans up import staging dir on failure
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  return { target, manifest };
}
