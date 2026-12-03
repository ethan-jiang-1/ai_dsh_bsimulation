#!/usr/bin/env node
/**
 * The assembled model-visible surface: the pack's presets, skill descriptions,
 * client inject list, and the runtime composition ids, captured as one
 * reviewable JSON file.
 *
 *   node tools/evidence/surface.mjs --home runtime/harness-home --check
 *   node tools/evidence/surface.mjs --pack packages/bizsim-pack --stdout
 *   node tools/evidence/surface.mjs --home runtime/harness-home --record --out runtime/reports/surface/dev.json
 *
 * `--home` reads the pack installed in that DSH home and the real
 * `dsh --profile bizsim --dump-config`; without it only the pack half is
 * available. The snapshot is keyless; a recorded model turn is a separate card
 * (it needs a credential).
 *
 * The tracked `snapshots/surface/assembled.json` has one writer:
 * `node checks/release/profile-smoke.mjs --record-surface`, because it records
 * from a clean tarball install. This CLI records a scratch copy under
 * `runtime/` by default; pass `--out` for a deliberate destination.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_OUT = path.join(ROOT, 'snapshots/surface/assembled.json');

function flag(argv, name, fallback = null) {
  const index = argv.indexOf(name);
  if (index < 0) return fallback;
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`missing value for ${name}`);
  return value;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function normalizeText(text) {
  return String(text).replace(/\r\n/g, '\n').split('\n').map((line) => line.replace(/\s+$/, '')).join('\n').trimEnd();
}

function skillOf(packRoot, role, dir) {
  const file = path.join(packRoot, 'presets', role, 'skills', dir, 'SKILL.md');
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  const description = text.match(/^description:\s*(.+)$/m)?.[1]?.trim();
  if (!description) throw new Error(`${path.relative(packRoot, file)} has no description`);
  return { name: dir, description };
}

function presetsOf(packRoot) {
  const dir = path.join(packRoot, 'presets');
  const out = {};
  for (const role of fs.readdirSync(dir).sort()) {
    const patchFile = path.join(dir, role, 'preset.patch.yml');
    if (!fs.existsSync(patchFile)) continue;
    const skillsDir = path.join(dir, role, 'skills');
    const skills = [];
    if (fs.existsSync(skillsDir)) {
      for (const name of fs.readdirSync(skillsDir).sort()) {
        const skill = skillOf(packRoot, role, name);
        if (skill) skills.push(skill);
      }
    }
    out[role] = { patch: normalizeText(fs.readFileSync(patchFile, 'utf8')), skills };
  }
  return out;
}

/**
 * The resident-prompt ledger (L2 诊断 D6): bytes the model sees before it reads
 * a skill body. A preset patch carries the persona prefix and the tool rows; the
 * skill catalog is the name + description of each SKILL.md; the bodies are
 * loaded on demand. One reviewer question —"is the Lead prompt too fat?"— needs
 * a number that moves with the surface, not a prose estimate.
 */
function sizesOf(packRoot, presets) {
  const per = {};
  const totals = { patchBytes: 0, skillCatalogBytes: 0, skillBodyBytes: 0, skills: 0 };
  for (const role of Object.keys(presets)) {
    const patchBytes = Buffer.byteLength(presets[role].patch, 'utf8');
    const skillDir = path.join(packRoot, 'presets', role, 'skills');
    let skillCatalogBytes = 0;
    let skillBodyBytes = 0;
    let skills = 0;
    if (fs.existsSync(skillDir)) {
      for (const name of fs.readdirSync(skillDir).sort()) {
        const file = path.join(skillDir, name, 'SKILL.md');
        if (!fs.existsSync(file)) continue;
        const text = fs.readFileSync(file, 'utf8');
        skillBodyBytes += Buffer.byteLength(text, 'utf8');
        const description = text.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? '';
        skillCatalogBytes += Buffer.byteLength(name + description, 'utf8');
        skills += 1;
      }
    }
    per[role] = { patchBytes, skillCatalogBytes, skillBodyBytes, skills };
    totals.patchBytes += patchBytes;
    totals.skillCatalogBytes += skillCatalogBytes;
    totals.skillBodyBytes += skillBodyBytes;
    totals.skills += skills;
  }
  return { presets: per, totals };
}

/** The runtime composition fingerprint and the BizSim-owned rows. */
function compositionOf(configText) {
  if (!configText) return null;
  const lines = normalizeText(configText).split('\n');
  const ids = [];
  const rows = [];
  let current = null;
  const flush = () => {
    if (!current) return;
    const id = current.id;
    if (/^(preset-|bizsim-)/.test(id)) rows.push(current.lines.join('\n'));
  };
  for (const line of lines) {
    const match = /^- id:\s*(\S+)\s*$/.exec(line);
    if (match) {
      flush();
      current = { id: match[1], lines: [line] };
      ids.push(match[1]);
    } else if (current) {
      current.lines.push(line);
    }
  }
  flush();
  return { ids, rows: rows.sort() };
}

/**
 * Build the canonical surface.
 * @param {{ packRoot: string, configText?: string | null, hostVersion?: string | null }} input
 */
export function surfaceOf({ packRoot, configText = null, hostVersion = null }) {
  const pkg = readJson(path.join(packRoot, 'package.json'));
  const presets = presetsOf(packRoot);
  return {
    format: 1,
    host: { version: hostVersion ?? null },
    pack: { name: pkg.name, version: pkg.version },
    client: {
      platform: pkg.dsh?.client?.platform ?? null,
      inject: [...(pkg.dsh?.client?.inject ?? [])].sort(),
    },
    presets,
    sizes: sizesOf(packRoot, presets),
    composition: compositionOf(configText),
  };
}

function dsh(home, args) {
  const bin = process.env.DSH_BIN ?? 'dsh';
  const result = spawnSync(bin, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, DSH_HOME: home, NODE_V8_COVERAGE: '' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`dsh ${args.join(' ')} failed (${result.status}): ${(result.stderr || result.stdout).slice(-800)}`);
  }
  return result.stdout;
}

/** A concise diff for review: which top-level part, which preset, which ids. */
export function surfaceDiff(expected, actual) {
  const problems = [];
  for (const key of ['format', 'host', 'pack', 'client']) {
    if (JSON.stringify(expected[key]) !== JSON.stringify(actual[key])) problems.push(`${key} changed`);
  }
  if (JSON.stringify(Object.keys(expected.presets)) !== JSON.stringify(Object.keys(actual.presets))) {
    problems.push(`preset roster changed: ${Object.keys(expected.presets).join(',')} -> ${Object.keys(actual.presets).join(',')}`);
  }
  for (const role of Object.keys(expected.presets)) {
    if (!actual.presets[role]) continue;
    if (expected.presets[role].patch !== actual.presets[role].patch) problems.push(`preset ${role}: patch text changed`);
    if (JSON.stringify(expected.presets[role].skills) !== JSON.stringify(actual.presets[role].skills)) {
      problems.push(`preset ${role}: skill catalog changed`);
    }
  }
  if (JSON.stringify(expected.composition) !== JSON.stringify(actual.composition)) {
    problems.push('runtime composition changed');
  }
  return problems;
}

function main() {
  const argv = process.argv.slice(2);
  const home = flag(argv, '--home', null);
  const packArg = flag(argv, '--pack', null);
  const record = argv.includes('--record');
  const check = argv.includes('--check');
  // Recording defaults to a scratch copy: the tracked snapshot belongs to the
  // clean-tarball release smoke, not to a developer home.
  const scratch = path.join(ROOT, 'runtime/reports/surface/assembled.json');
  const out = path.resolve(flag(argv, '--out', record ? scratch : DEFAULT_OUT));
  const stdout = argv.includes('--stdout');

  const packRoot = packArg
    ? path.resolve(packArg)
    : home
      ? path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
      : path.join(ROOT, 'packages/bizsim-pack');
  if (!fs.existsSync(packRoot)) throw new Error(`pack not found: ${packRoot}`);

  let configText = null;
  let hostVersion = null;
  if (home) {
    hostVersion = dsh(home, ['--version']).trim().replace(/^dsh\s+/, '');
    configText = dsh(home, ['--profile', 'bizsim', '--dump-config']);
  }
  const surface = surfaceOf({ packRoot, configText, hostVersion });
  const text = `${JSON.stringify(surface, null, 2)}\n`;

  // Writing is opt-in. A bare invocation used to rewrite the tracked snapshot,
  // so a reader who ran it to look would silently replace recorded evidence.
  if (stdout || (!record && !check)) process.stdout.write(text);
  if (record) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, text);
    process.stdout.write(`surface: wrote ${path.relative(ROOT, out)} (${Object.keys(surface.presets).length} presets, ${surface.composition?.ids.length ?? 0} rows)\n`);
    if (out !== DEFAULT_OUT) process.stdout.write('surface: tracked snapshot is recorded by checks/release/profile-smoke.mjs --record-surface\n');
  }
  if (check) {
    if (!fs.existsSync(out)) {
      process.stderr.write(`surface: missing snapshot ${path.relative(ROOT, out)}; run --record\n`);
      process.exitCode = 1;
      return;
    }
    const problems = surfaceDiff(readJson(out), surface);
    if (problems.length > 0) {
      process.stderr.write(`surface: drift in ${path.relative(ROOT, out)}\n${problems.map((p) => `  - ${p}`).join('\n')}\n`);
      process.exitCode = 1;
      return;
    }
    process.stdout.write(`surface: unchanged (${Object.keys(surface.presets).length} presets, ${surface.composition?.ids.length ?? 0} rows)\n`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`surface: ${error.message}\n`);
    process.exitCode = 1;
  }
}
