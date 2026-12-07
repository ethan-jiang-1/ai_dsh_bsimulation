#!/usr/bin/env node
/**
 * Baseline anti-relaxation guard for coverage, suite-census, mutants, and
 * complexity budgets.
 *
 *   node checks/quality/baseline-guard.mjs [--base <git-ref>] [--allow-relax "<reason>"] [--json]
 *
 * Static invariants always fail when violated (e.g. surviving mutants, invalid
 * coverage ignores, negative allowances). When `--base <ref>` (or
 * `BSIM_BASELINE_BASE`) is given, any unidirectional loosening relative to the
 * base ref fails with remediation hints unless explicitly acknowledged.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../gates/lib.mjs';

export const BASELINE_PATHS = {
  coverage: 'checks/quality/coverage-baseline.json',
  census: 'checks/test/suite-census.json',
  mutants: 'checks/mutants/baseline.json',
  complexity: 'checks/quality/complexity-budget.json',
};

export const NEW_FILE_MAX_UNCOVERED = {
  host: 8,
  client: 12,
};

const RELAX_HINT = 'protected baseline relaxation: revert the loosening or obtain independent review and set BSIM_ALLOW_BASELINE_RELAX="<reason>"';

function stripScriptExt(rel) {
  return String(rel).replace(/\.(?:mjs|js|ts|tsx)$/, '');
}

function isLegacyScript(rel) {
  return /\.(?:mjs|js)$/.test(String(rel));
}

function isTypeScriptFile(rel) {
  return /\.(?:ts|tsx)$/.test(String(rel));
}

const CLIENT_PREFIX = 'packages/bizsim-pack/src/client/';
const CLIENT_TOP_RE = /^packages\/bizsim-pack\/src\/client\/([^/]+)\.mjs$/;
const CLIENT_SURFACE_RE = /^packages\/bizsim-pack\/src\/client\/surfaces\/([^/]+)\.mjs$/;

/** Build 1:1 unique rename map (`newTsPath -> oldJsPath`) across removed JS and added TS entries. */
function buildRenameMap(baseKeys, currKeys) {
  const removedByStem = new Map();
  for (const oldKey of baseKeys) {
    if (currKeys.has(oldKey) || !isLegacyScript(oldKey)) continue;
    const stem = stripScriptExt(oldKey);
    const list = removedByStem.get(stem) ?? [];
    list.push(oldKey);
    removedByStem.set(stem, list);
  }
  const addedByStem = new Map();
  for (const newKey of currKeys) {
    if (baseKeys.has(newKey) || !isTypeScriptFile(newKey)) continue;
    const stem = stripScriptExt(newKey);
    const list = addedByStem.get(stem) ?? [];
    list.push(newKey);
    addedByStem.set(stem, list);
  }
  const renamedToOld = new Map();
  const matchedOld = new Set();
  for (const [stem, newList] of addedByStem) {
    const oldList = removedByStem.get(stem);
    if (newList.length === 1 && oldList?.length === 1) {
      renamedToOld.set(newList[0], oldList[0]);
      matchedOld.add(oldList[0]);
    }
  }

  // Pass 2: 3-layer client move continuity (`src/client/<stem>.mjs -> src/client/contract/<stem>.ts(x)`,
  // then `src/client/surfaces/<stem>.mjs -> remaining unique src/client/<domain|contract>/<stem>.ts(x)`).
  const unmatchedOld = [...baseKeys].filter((k) => !currKeys.has(k) && isLegacyScript(k) && !matchedOld.has(k));
  const unmatchedNew = [...currKeys].filter((k) => !baseKeys.has(k) && isTypeScriptFile(k) && !renamedToOld.has(k));
  const remainingNewSet = new Set(unmatchedNew);

  for (const oldKey of unmatchedOld) {
    const m = oldKey.match(CLIENT_TOP_RE);
    if (!m) continue;
    const contractMatches = [...remainingNewSet].filter((newKey) => (
      newKey === `${CLIENT_PREFIX}contract/${m[1]}.ts` || newKey === `${CLIENT_PREFIX}contract/${m[1]}.tsx`
    ));
    if (contractMatches.length === 1) {
      renamedToOld.set(contractMatches[0], oldKey);
      matchedOld.add(oldKey);
      remainingNewSet.delete(contractMatches[0]);
    }
  }

  const remainingByBaseStem = new Map();
  for (const newKey of remainingNewSet) {
    if (!newKey.startsWith(CLIENT_PREFIX)) continue;
    const baseStem = stripScriptExt(path.posix.basename(newKey));
    const list = remainingByBaseStem.get(baseStem) ?? [];
    list.push(newKey);
    remainingByBaseStem.set(baseStem, list);
  }
  const surfaceOldByStem = new Map();
  for (const oldKey of unmatchedOld) {
    if (matchedOld.has(oldKey)) continue;
    const m = oldKey.match(CLIENT_SURFACE_RE);
    if (!m) continue;
    const list = surfaceOldByStem.get(m[1]) ?? [];
    list.push(oldKey);
    surfaceOldByStem.set(m[1], list);
  }
  for (const [stem, oldList] of surfaceOldByStem) {
    const newList = remainingByBaseStem.get(stem);
    if (oldList.length === 1 && newList?.length === 1) {
      renamedToOld.set(newList[0], oldList[0]);
      matchedOld.add(oldList[0]);
      remainingNewSet.delete(newList[0]);
    }
  }

  return renamedToOld;
}

function readJsonFile(filePath, label) {
  if (!fs.existsSync(filePath)) return { error: `${label}: missing baseline file` };
  try {
    return { data: JSON.parse(fs.readFileSync(filePath, 'utf8')) };
  } catch (error) {
    return { error: `${label}: invalid JSON (${error.message})` };
  }
}

function readGitJson(root, ref, rel, label) {
  try {
    const raw = execFileSync('git', ['show', `${ref}:${rel}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { data: JSON.parse(raw) };
  } catch (error) {
    return { error: `${label}: cannot read ${rel} from git ref ${ref} (${error.message.split('\n')[0]})` };
  }
}

function validateIgnoreEntry(scopeLabel, file, ignore, errors) {
  if (!ignore) return;
  const lines = Array.isArray(ignore.lines) ? ignore.lines : [];
  if (lines.length === 0) errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore needs a non-empty lines array`);
  if (lines.some((line) => !Number.isInteger(line) || line <= 0)) errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore lines must be positive integers`);
  if (new Set(lines).size !== lines.length) errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore lines must be unique`);
  if (!String(ignore.reason ?? '').trim()) errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore needs a reason`);
  if (!String(ignore.remove ?? '').trim()) errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): ignore needs a remove condition`);
}

function checkStaticCoverage(coverage, errors) {
  if (!coverage || typeof coverage !== 'object' || coverage.format !== 3) {
    errors.push(`${BASELINE_PATHS.coverage}: expected format 3 baseline`);
    return;
  }
  for (const field of ['branchFloor', 'clientBranchFloor', 'lineAllowance', 'clientLineAllowance']) {
    if (!Number.isFinite(coverage[field]) || coverage[field] < 0) {
      errors.push(`${BASELINE_PATHS.coverage}: ${field} must be a non-negative finite number`);
    }
  }
  for (const [scopeLabel, map] of [['host', coverage.files], ['client', coverage.client?.files]]) {
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      errors.push(`${BASELINE_PATHS.coverage}: missing ${scopeLabel} files map`);
      continue;
    }
    for (const [file, entry] of Object.entries(map)) {
      if (!entry || !Number.isInteger(entry.maxUncovered) || entry.maxUncovered < 0) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): maxUncovered must be a non-negative integer`);
      }
      validateIgnoreEntry(scopeLabel, file, entry?.ignore, errors);
    }
  }
  for (const [file, entry] of Object.entries(coverage.exempt ?? {})) {
    if (!String(entry?.reason ?? '').trim()) errors.push(`${BASELINE_PATHS.coverage} (exempt ${file}): exemption needs a reason`);
    if (!String(entry?.remove ?? '').trim()) errors.push(`${BASELINE_PATHS.coverage} (exempt ${file}): exemption needs a remove condition`);
  }
}

function checkStaticCensus(census, errors) {
  if (!census || typeof census !== 'object' || census.schema !== 2 || !census.suites || typeof census.suites !== 'object' || Array.isArray(census.suites)) {
    errors.push(`${BASELINE_PATHS.census}: expected schema 2 with a suites map`);
    return;
  }
  const entries = Object.entries(census.suites);
  if (entries.length === 0) {
    errors.push(`${BASELINE_PATHS.census}: suites map must not be empty`);
    return;
  }
  for (const [rel, entry] of entries) {
    if (!entry || typeof entry.lane !== 'string' || !entry.lane || !Number.isInteger(entry.tests) || entry.tests < 0) {
      errors.push(`${BASELINE_PATHS.census} (${rel}): expected { lane, tests >= 0 }`);
    }
  }
}

function checkStaticMutants(mutants, errors) {
  if (!mutants || typeof mutants !== 'object' || mutants.format !== 1) {
    errors.push(`${BASELINE_PATHS.mutants}: expected format 1 mutation baseline`);
    return;
  }
  if (!Number.isInteger(mutants.total) || mutants.total <= 0) {
    errors.push(`${BASELINE_PATHS.mutants}: total must be a positive integer`);
  }
  if (!Number.isInteger(mutants.killed) || mutants.killed !== mutants.total) {
    errors.push(`${BASELINE_PATHS.mutants}: killed (${mutants.killed}) !== total (${mutants.total}); fix surviving mutants instead of accepting survivors`);
  }
  if (!Array.isArray(mutants.survivors) || mutants.survivors.length > 0) {
    const label = Array.isArray(mutants.survivors) ? (mutants.survivors.join(', ') || 'empty') : 'invalid type';
    errors.push(`${BASELINE_PATHS.mutants}: survivors must be empty (found ${label})`);
  }
}

function checkStaticComplexity(complexity, errors) {
  if (!complexity || typeof complexity !== 'object' || !Number.isInteger(complexity.max) || complexity.max < 1) {
    errors.push(`${BASELINE_PATHS.complexity}: max must be a positive integer`);
    return;
  }
  const allow = complexity.allow ?? {};
  if (typeof allow !== 'object' || Array.isArray(allow)) {
    errors.push(`${BASELINE_PATHS.complexity}: allow must be an object`);
    return;
  }
  for (const [fn, limit] of Object.entries(allow)) {
    if (!Number.isInteger(limit) || limit <= complexity.max) {
      errors.push(`${BASELINE_PATHS.complexity} (${fn}): allowlist value (${limit}) must be an integer > max (${complexity.max})`);
    }
  }
}

/** Check static baseline invariants without needing a prior git revision. */
export function staticBaselineProblems({ coverage, census, mutants, complexity } = {}) {
  const errors = [];
  if (coverage !== undefined) checkStaticCoverage(coverage, errors);
  if (census !== undefined) checkStaticCensus(census, errors);
  if (mutants !== undefined) checkStaticMutants(mutants, errors);
  if (complexity !== undefined) checkStaticComplexity(complexity, errors);
  return errors;
}

function checkCoverageRelaxation(base, current, errors) {
  if (!base || !current) return;
  if (Number.isFinite(base.branchFloor) && Number.isFinite(current.branchFloor) && current.branchFloor < base.branchFloor) {
    errors.push(`${BASELINE_PATHS.coverage}: branchFloor lowered ${base.branchFloor} -> ${current.branchFloor} (${RELAX_HINT})`);
  }
  if (Number.isFinite(base.clientBranchFloor) && Number.isFinite(current.clientBranchFloor) && current.clientBranchFloor < base.clientBranchFloor) {
    errors.push(`${BASELINE_PATHS.coverage}: clientBranchFloor lowered ${base.clientBranchFloor} -> ${current.clientBranchFloor} (${RELAX_HINT})`);
  }
  if (Number.isFinite(base.lineAllowance) && Number.isFinite(current.lineAllowance) && current.lineAllowance > base.lineAllowance) {
    errors.push(`${BASELINE_PATHS.coverage}: lineAllowance raised ${base.lineAllowance} -> ${current.lineAllowance} (${RELAX_HINT})`);
  }
  if (Number.isFinite(base.clientLineAllowance) && Number.isFinite(current.clientLineAllowance) && current.clientLineAllowance > base.clientLineAllowance) {
    errors.push(`${BASELINE_PATHS.coverage}: clientLineAllowance raised ${base.clientLineAllowance} -> ${current.clientLineAllowance} (${RELAX_HINT})`);
  }
  for (const [scopeLabel, baseFiles, currFiles] of [
    ['host', base.files ?? {}, current.files ?? {}],
    ['client', base.client?.files ?? {}, current.client?.files ?? {}],
  ]) {
    const renamedToOld = buildRenameMap(new Set(Object.keys(baseFiles)), new Set(Object.keys(currFiles)));
    const checkEntryContinuity = (baseKey, currKey, baseEntry, currEntry) => {
      const label = baseKey === currKey ? currKey : `${baseKey} -> ${currKey}`;
      if (Number.isInteger(baseEntry?.maxUncovered) && Number.isInteger(currEntry?.maxUncovered) && currEntry.maxUncovered > baseEntry.maxUncovered) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${label}): maxUncovered raised ${baseEntry.maxUncovered} -> ${currEntry.maxUncovered} (${RELAX_HINT})`);
      }
      const baseIgnoreLines = new Set(Array.isArray(baseEntry?.ignore?.lines) ? baseEntry.ignore.lines : []);
      const currIgnoreLines = Array.isArray(currEntry?.ignore?.lines) ? currEntry.ignore.lines : [];
      const addedIgnoreLines = currIgnoreLines.filter((line) => !baseIgnoreLines.has(line));
      if (addedIgnoreLines.length > 0) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${label}): ignore.lines expanded with [${addedIgnoreLines.join(', ')}] (${RELAX_HINT})`);
      }
    };
    for (const [file, baseEntry] of Object.entries(baseFiles)) {
      const currEntry = currFiles[file];
      if (!currEntry) continue;
      checkEntryContinuity(file, file, baseEntry, currEntry);
    }
    const newFileCap = NEW_FILE_MAX_UNCOVERED[scopeLabel];
    for (const [file, currEntry] of Object.entries(currFiles)) {
      if (Object.hasOwn(baseFiles, file)) continue;
      const oldFile = renamedToOld.get(file);
      if (oldFile !== undefined) {
        checkEntryContinuity(oldFile, file, baseFiles[oldFile], currEntry);
        continue;
      }
      if (currEntry?.ignore) {
        errors.push(`${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): new ignore entry added (${RELAX_HINT})`);
      }
      if (Number.isInteger(currEntry?.maxUncovered) && currEntry.maxUncovered > newFileCap) {
        errors.push(
          `${BASELINE_PATHS.coverage} (${scopeLabel} ${file}): new file maxUncovered (${currEntry.maxUncovered}) exceeds cap ${newFileCap} (${RELAX_HINT})`,
        );
      }
    }
  }
  for (const file of Object.keys(current.exempt ?? {})) {
    if (!base.exempt?.[file]) {
      errors.push(`${BASELINE_PATHS.coverage}: new exempt entry added for ${file} (${RELAX_HINT})`);
    }
  }
}

function checkCensusRelaxation(base, current, errors) {
  if (!base?.suites || !current?.suites) return;
  const baseEntries = Object.entries(base.suites);
  const currEntries = Object.entries(current.suites);
  const baseTotal = baseEntries.reduce((sum, [, e]) => sum + (e?.tests ?? 0), 0);
  const currTotal = currEntries.reduce((sum, [, e]) => sum + (e?.tests ?? 0), 0);

  let removedTests = 0;
  let addedTests = 0;
  let addedSuites = 0;
  const deletedSuites = [];
  const reducedSuites = [];

  for (const [rel, entry] of baseEntries) {
    if (!Object.hasOwn(current.suites, rel)) {
      removedTests += entry?.tests ?? 0;
      deletedSuites.push(`${rel} (${entry?.tests ?? 0})`);
    } else if ((current.suites[rel]?.tests ?? 0) < (entry?.tests ?? 0)) {
      reducedSuites.push({ rel, before: entry.tests, after: current.suites[rel].tests });
    }
  }
  for (const [rel, entry] of currEntries) {
    if (!Object.hasOwn(base.suites, rel)) {
      addedSuites += 1;
      addedTests += entry?.tests ?? 0;
    }
  }

  if (currTotal < baseTotal) {
    errors.push(`${BASELINE_PATHS.census}: net static test count dropped ${baseTotal} -> ${currTotal} (${RELAX_HINT})`);
  }
  const droppedInExisting = reducedSuites.reduce((sum, item) => sum + (item.before - item.after), 0);
  const combinedDeficit = removedTests + droppedInExisting;
  const unreplacedDelete = deletedSuites.length > 0 && (currTotal < baseTotal || addedSuites === 0 || addedTests < combinedDeficit);
  if (unreplacedDelete) {
    errors.push(`${BASELINE_PATHS.census}: suite(s) removed without equivalent replacement [${deletedSuites.join(', ')}] (${RELAX_HINT})`);
  }
  if (reducedSuites.length > 0 && (currTotal < baseTotal || addedTests < combinedDeficit)) {
    for (const item of reducedSuites) {
      errors.push(`${BASELINE_PATHS.census}: ${item.rel} static test count dropped ${item.before} -> ${item.after} (${RELAX_HINT})`);
    }
  }
}

function checkMutantsRelaxation(base, current, errors) {
  if (!base || !current) return;
  if (Number.isInteger(base.total) && Number.isInteger(current.total) && current.total < base.total) {
    errors.push(`${BASELINE_PATHS.mutants}: total mutants decreased ${base.total} -> ${current.total} (${RELAX_HINT})`);
  }
  if (Number.isInteger(base.killed) && Number.isInteger(current.killed) && current.killed < base.killed) {
    errors.push(`${BASELINE_PATHS.mutants}: killed mutants decreased ${base.killed} -> ${current.killed} (${RELAX_HINT})`);
  }
  if (current.killed !== current.total || (current.survivors?.length ?? 0) > 0) {
    errors.push(`${BASELINE_PATHS.mutants}: baseline must remain all-killed with 0 survivors (${RELAX_HINT})`);
  }
}

function checkComplexityRelaxation(base, current, errors) {
  if (!base || !current) return;
  if (Number.isInteger(base.max) && Number.isInteger(current.max) && current.max > base.max) {
    errors.push(`${BASELINE_PATHS.complexity}: max complexity raised ${base.max} -> ${current.max} (${RELAX_HINT})`);
  }
  const baseAllow = base.allow ?? {};
  const currAllow = current.allow ?? {};
  const splitFnKey = (key) => {
    const idx = key.indexOf('::');
    return idx < 0 ? null : { file: key.slice(0, idx), fn: key.slice(idx + 2) };
  };
  const removedByStem = new Map();
  for (const key of Object.keys(baseAllow)) {
    if (currAllow[key] !== undefined) continue;
    const parts = splitFnKey(key);
    if (!parts || !isLegacyScript(parts.file)) continue;
    const stemKey = `${stripScriptExt(parts.file)}::${parts.fn}`;
    const list = removedByStem.get(stemKey) ?? [];
    list.push(key);
    removedByStem.set(stemKey, list);
  }
  const addedByStem = new Map();
  for (const key of Object.keys(currAllow)) {
    if (baseAllow[key] !== undefined) continue;
    const parts = splitFnKey(key);
    if (!parts || !isTypeScriptFile(parts.file)) continue;
    const stemKey = `${stripScriptExt(parts.file)}::${parts.fn}`;
    const list = addedByStem.get(stemKey) ?? [];
    list.push(key);
    addedByStem.set(stemKey, list);
  }
  for (const [fn, limit] of Object.entries(currAllow)) {
    if (baseAllow[fn] !== undefined) {
      if (limit > baseAllow[fn]) {
        errors.push(`${BASELINE_PATHS.complexity}: allowlist for ${fn} raised ${baseAllow[fn]} -> ${limit} (${RELAX_HINT})`);
      }
      continue;
    }
    const parts = splitFnKey(fn);
    const stemKey = parts && isTypeScriptFile(parts.file) ? `${stripScriptExt(parts.file)}::${parts.fn}` : null;
    const oldMatches = stemKey ? removedByStem.get(stemKey) : null;
    const newMatches = stemKey ? addedByStem.get(stemKey) : null;
    if (oldMatches?.length === 1 && newMatches?.length === 1) {
      const oldKey = oldMatches[0];
      if (limit > baseAllow[oldKey]) {
        errors.push(`${BASELINE_PATHS.complexity}: allowlist for ${oldKey} -> ${fn} raised ${baseAllow[oldKey]} -> ${limit} (${RELAX_HINT})`);
      }
      continue;
    }
    errors.push(`${BASELINE_PATHS.complexity}: new complexity debt allowlist added for ${fn}=${limit} (${RELAX_HINT})`);
  }
}

/** Detect unidirectional relaxation across all four baseline JSON files. */
export function baselineRelaxationProblems({ base = {}, current = {} } = {}) {
  const errors = [];
  checkCoverageRelaxation(base.coverage, current.coverage, errors);
  checkCensusRelaxation(base.census, current.census, errors);
  checkMutantsRelaxation(base.mutants, current.mutants, errors);
  checkComplexityRelaxation(base.complexity, current.complexity, errors);
  return errors;
}

/** Repository gate entry: checks static invariants and optional `--base` diff. */
export function checkBaselineGuard(root = repoRoot(), { baseRef = null, allowRelax = null } = {}) {
  const errors = [];
  const warnings = [];
  const current = {};
  for (const [key, rel] of Object.entries(BASELINE_PATHS)) {
    const res = readJsonFile(path.join(root, rel), rel);
    if (res.error) errors.push(res.error);
    else current[key] = res.data;
  }
  errors.push(...staticBaselineProblems(current));

  const effectiveBase = baseRef ?? (String(process.env.BSIM_BASELINE_BASE ?? '').trim() || null);
  const relaxReason = String(allowRelax ?? process.env.BSIM_ALLOW_BASELINE_RELAX ?? '').trim() || null;

  if (effectiveBase) {
    const base = {};
    const gitErrors = [];
    for (const [key, rel] of Object.entries(BASELINE_PATHS)) {
      const res = readGitJson(root, effectiveBase, rel, rel);
      if (res.error) gitErrors.push(res.error);
      else base[key] = res.data;
    }
    if (gitErrors.length > 0) {
      errors.push(...gitErrors);
    } else {
      const relaxErrors = baselineRelaxationProblems({ base, current });
      if (relaxErrors.length > 0) {
        if (relaxReason) {
          for (const msg of relaxErrors) warnings.push(`acknowledged (${relaxReason}): ${msg}`);
        } else {
          errors.push(...relaxErrors);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

function parseCli(argv) {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv;
  const out = { root: null, baseRef: null, allowRelax: null, json: false, help: false };
  for (let i = 0; i < normalized.length; i += 1) {
    const arg = normalized[i];
    if (arg === '--json') out.json = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--root') {
      const val = normalized[i + 1];
      if (!val || val.startsWith('--')) throw new Error('--root needs a directory path');
      out.root = path.resolve(val);
      i += 1;
    } else if (arg === '--base') {
      const val = normalized[i + 1];
      if (!val || val.startsWith('--')) throw new Error('--base needs a git ref');
      out.baseRef = val;
      i += 1;
    } else if (arg === '--allow-relax') {
      const val = normalized[i + 1];
      if (!val || val.startsWith('--')) throw new Error('--allow-relax needs a reason');
      out.allowRelax = val;
      i += 1;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return out;
}

function main() {
  let opts;
  try {
    opts = parseCli(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`baseline-guard: ${error.message}\n`);
    return 2;
  }
  if (opts.help) {
    process.stdout.write('usage: node checks/quality/baseline-guard.mjs [--root <dir>] [--base <ref>] [--allow-relax "<reason>"] [--json]\n');
    return 0;
  }
  const result = checkBaselineGuard(opts.root ?? repoRoot(), opts);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    for (const w of result.warnings) process.stdout.write(`WARN ${w}\n`);
    for (const e of result.errors) process.stderr.write(`FAIL ${e}\n`);
    process.stdout.write(`baseline-guard: ${result.ok ? 'PASS' : `FAIL (${result.errors.length} error(s))`}\n`);
  }
  return result.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
