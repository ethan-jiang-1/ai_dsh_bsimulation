import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { repoRoot } from './lib.mjs';

export const CLIENT_DOMAIN_BASELINE_PATH = 'checks/quality/client-domain-graph.baseline.json';

const CLIENT_DIR = 'packages/bizsim-pack/src/client';
const CONTRACT_DIRS = new Set(['contract']);
const ASSEMBLY_FILES = new Set([
  'apply.ts',
  'apply.tsx',
  'apply.mjs',
  'index.ts',
  'index.tsx',
  'index.mjs',
  'registration.ts',
  'registration.tsx',
  'registration.mjs',
]);

function listClientSources(clientDir) {
  if (!fs.existsSync(clientDir)) return [];
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /\.(?:ts|tsx|mjs|js)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        out.push(path.relative(clientDir, full).split(path.sep).join('/'));
      }
    }
  };
  walk(clientDir);
  return out.sort();
}

function stripExt(rel) {
  return String(rel).replace(/\.(?:ts|tsx|mjs|js)$/, '');
}

function domainOf(rel) {
  const idx = rel.indexOf('/');
  return idx === -1 ? '' : rel.slice(0, idx);
}

/**
 * Resolve domain unit for layering:
 * - `contract/` -> `contract` (layer 0)
 * - `<domain>/...` where `<domain> !== 'surfaces'` -> `<domain>` (layer 1)
 * - legacy `surfaces/<name>` -> `surfaces/<stem>` so intra-surfaces sibling imports are still tracked (layer 1)
 * - top-level -> `''`
 */
function domainUnitOf(rel) {
  const top = domainOf(rel);
  if (top === '') return '';
  if (CONTRACT_DIRS.has(top)) return 'contract';
  if (top === 'surfaces') {
    const rest = rel.slice('surfaces/'.length);
    const sub = domainOf(rest);
    return sub ? `surfaces/${sub}` : `surfaces/${stripExt(rest)}`;
  }
  return top;
}

function collectRelativeImports(rel, sourceText) {
  const lower = rel.toLowerCase();
  const kind = lower.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : lower.endsWith('.ts')
      ? ts.ScriptKind.TS
      : ts.ScriptKind.JS;
  const sourceFile = ts.createSourceFile(rel, sourceText, ts.ScriptTarget.ES2024, true, kind);
  const specs = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      && node.moduleSpecifier
      && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      if (spec.startsWith('.')) specs.push(spec);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return specs;
}

function resolveImport(rel, spec, availableSet) {
  const raw = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
  if (raw === '..' || raw.startsWith('../')) return null;
  if (availableSet.has(raw)) return raw;
  for (const ext of ['.ts', '.tsx', '.mjs', '.js', '/index.ts', '/index.tsx', '/index.mjs']) {
    if (availableSet.has(`${raw}${ext}`)) return `${raw}${ext}`;
  }
  const stem = stripExt(raw);
  for (const ext of ['.ts', '.tsx', '.mjs', '.js']) {
    if (availableSet.has(`${stem}${ext}`)) return `${stem}${ext}`;
  }
  return raw;
}

function detectCycles(adjacency) {
  const state = new Map(); // 0=unvisited, 1=visiting, 2=done
  const stack = [];
  const cycles = new Set();
  const dfs = (node) => {
    state.set(node, 1);
    stack.push(node);
    for (const next of adjacency.get(node) ?? []) {
      const st = state.get(next) ?? 0;
      if (st === 1) {
        const idx = stack.indexOf(next);
        const loop = stack.slice(idx);
        const minNode = [...loop].sort()[0];
        const minIdx = loop.indexOf(minNode);
        const rotated = [...loop.slice(minIdx), ...loop.slice(0, minIdx), minNode];
        cycles.add(rotated.join(' -> '));
      } else if (st === 0 && adjacency.has(next)) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  };
  for (const node of [...adjacency.keys()].sort()) {
    if ((state.get(node) ?? 0) === 0) dfs(node);
  }
  return [...cycles].sort();
}

/** Analyze `src/client/` layering violations and import cycles. */
export function analyzeClientDomainGraph(root) {
  const clientDir = path.join(root, CLIENT_DIR);
  const files = listClientSources(clientDir);
  if (files.length === 0) {
    return { files: [], violations: [], cycles: [], empty: true };
  }
  const fileSet = new Set(files);
  const adjacency = new Map(files.map((f) => [f, []]));
  const violations = [];

  for (const rel of files) {
    const fromDomain = domainOf(rel);
    const fromUnit = domainUnitOf(rel);
    const isAssembly = fromDomain === '' && ASSEMBLY_FILES.has(rel);
    const sourceText = fs.readFileSync(path.join(clientDir, rel), 'utf8');
    const specs = collectRelativeImports(rel, sourceText);

    for (const spec of specs) {
      const resolved = resolveImport(rel, spec, fileSet);
      if (!resolved) continue; // outside src/client/
      if (fileSet.has(resolved)) adjacency.get(rel).push(resolved);
      if (isAssembly) continue;

      const toDomain = domainOf(resolved);
      const toUnit = domainUnitOf(resolved);
      if (CONTRACT_DIRS.has(fromDomain)) {
        if (toDomain !== '' && !CONTRACT_DIRS.has(toDomain)) {
          violations.push({
            edge: `${rel} -> ${resolved}`,
            reason: `contract/ imports domain "${toUnit}" (layer 0 cannot depend on layer 1)`,
          });
        }
        continue;
      }
      if (toDomain === '' || CONTRACT_DIRS.has(toDomain)) continue;
      if (fromUnit === toUnit) continue;
      violations.push({
        edge: `${rel} -> ${resolved}`,
        reason: fromDomain === ''
          ? `top-level non-assembly file imports domain "${toUnit}" (only apply/index may assemble)`
          : `domain "${fromUnit}" imports sibling domain "${toUnit}" (route shared API through contract/)`,
      });
    }
  }

  return {
    files,
    violations: violations.sort((a, b) => a.edge.localeCompare(b.edge)),
    cycles: detectCycles(adjacency),
    empty: false,
  };
}

export function clientDomainGraphProblems(analysis, baseline) {
  if (analysis.empty) {
    return [`verify-client-domain-graph: no files found under ${CLIENT_DIR}`];
  }
  if (!baseline || typeof baseline !== 'object' || baseline.format !== 1) {
    return [`${CLIENT_DOMAIN_BASELINE_PATH}: expected format 1 baseline`];
  }
  const legacyEdges = Array.isArray(baseline.legacyEdges) ? baseline.legacyEdges : null;
  const legacyCycles = Array.isArray(baseline.legacyCycles) ? baseline.legacyCycles : null;
  if (!legacyEdges || !legacyCycles) {
    return [`${CLIENT_DOMAIN_BASELINE_PATH}: legacyEdges and legacyCycles arrays are required`];
  }
  const edgeAllow = new Set(legacyEdges);
  const cycleAllow = new Set(legacyCycles);
  const errors = [];
  const liveEdges = new Set(analysis.violations.map((v) => v.edge));
  const liveCycles = new Set(analysis.cycles);

  for (const v of analysis.violations) {
    if (!edgeAllow.has(v.edge)) {
      errors.push(`verify-client-domain-graph: new layering violation ${v.edge} — ${v.reason}`);
    }
  }
  for (const edge of edgeAllow) {
    if (!liveEdges.has(edge)) {
      errors.push(`${CLIENT_DOMAIN_BASELINE_PATH}: stale legacyEdge ${edge} is resolved; remove it`);
    }
  }
  for (const cycle of analysis.cycles) {
    if (!cycleAllow.has(cycle)) {
      errors.push(`verify-client-domain-graph: new import cycle detected: ${cycle}`);
    }
  }
  for (const cycle of cycleAllow) {
    if (!liveCycles.has(cycle)) {
      errors.push(`${CLIENT_DOMAIN_BASELINE_PATH}: stale legacyCycle ${cycle} is resolved; remove it`);
    }
  }
  return errors.sort();
}

export function checkClientDomainGraph(root = repoRoot()) {
  const baselinePath = path.join(root, CLIENT_DOMAIN_BASELINE_PATH);
  if (!fs.existsSync(baselinePath)) {
    return { ok: false, errors: [`verify-client-domain-graph: missing ${CLIENT_DOMAIN_BASELINE_PATH}`] };
  }
  let baseline;
  try {
    baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  } catch (error) {
    return { ok: false, errors: [`verify-client-domain-graph: invalid ${CLIENT_DOMAIN_BASELINE_PATH}: ${error.message}`] };
  }
  const analysis = analyzeClientDomainGraph(root);
  const errors = clientDomainGraphProblems(analysis, baseline);
  return { ok: errors.length === 0, errors };
}
