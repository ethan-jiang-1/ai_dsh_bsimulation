import fs from 'node:fs';
import path from 'node:path';
import { exists, has } from './lib.mjs';

/**
 * Rows of the Step 2 capability table. The table is the owner of the map:
 * a capability with no row, or a row with no `spec.md`, is a hole.
 */
function capabilityRows(method) {
  const start = method.search(/^##\s+Step 2\b/m);
  if (start < 0) return null;
  const after = method.slice(start);
  const end = after.search(/^##\s+Step 2\.5\b/m);
  const block = end >= 0 ? after.slice(0, end) : after;
  const rows = [];
  for (const line of block.split('\n')) {
    const match = line.match(/^\|\s*([^|]+?)\s*\|\s*`([a-z0-9][a-z0-9/-]*)`\s*\|?\s*$/);
    if (match) rows.push(match[2]);
  }
  return rows;
}

function capabilitySpecs(specsDir) {
  if (!exists(specsDir)) return [];
  return fs
    .readdirSync(specsDir, { recursive: true })
    .filter((file) => String(file).endsWith('spec.md'))
    .map((file) => String(file).split(path.sep).slice(0, -1).join('/'))
    .filter(Boolean);
}

export function checkProcess(root) {
  const errors = [];
  for (const rel of ['_backlog/issues', '_backlog/bugs', '_backlog/research', '_backlog/methods', '_backlog/triggers.md', '_backlog/README.md']) {
    if (!exists(path.join(root, rel))) errors.push(`missing ${rel}`);
  }
  const methodFile = path.join(root, '_backlog/methods/issues-to-openspec.md');
  if (!exists(methodFile)) {
    errors.push('missing _backlog/methods/issues-to-openspec.md');
  } else {
    const method = fs.readFileSync(methodFile, 'utf8');
    for (const needle of ['Change cardinality', 'Change map', 'Step 2.5']) {
      if (!has(method, needle)) errors.push(`issues-to-openspec method missing: ${needle}`);
    }
    const specsDir = path.join(root, 'openspec/specs');
    if (!exists(specsDir)) {
      errors.push('missing openspec/specs');
    } else {
      const rows = capabilityRows(method);
      if (rows === null) {
        errors.push('issues-to-openspec Step 2 capability table not found');
      } else {
        const rowSet = new Set(rows);
        const specSet = new Set(capabilitySpecs(specsDir));
        for (const capability of rowSet) {
          if (!specSet.has(capability)) errors.push(`capability map names ${capability} but openspec/specs/${capability}/spec.md is missing`);
        }
        for (const capability of specSet) {
          if (!rowSet.has(capability)) errors.push(`issues-to-openspec capability map missing: ${capability}`);
        }
      }
    }
  }
  const issueReadme = path.join(root, '_backlog/issues/README.md');
  if (!exists(issueReadme) || !has(fs.readFileSync(issueReadme, 'utf8'), 'Change map')) {
    errors.push('_backlog/issues/README.md missing Change map');
  }
  const proposalTemplate = path.join(root, 'openspec/schemas/bizsim/templates/proposal.md');
  if (!exists(proposalTemplate) || !has(fs.readFileSync(proposalTemplate, 'utf8'), 'Decomposition')) {
    errors.push('openspec/schemas/bizsim/templates/proposal.md missing Decomposition');
  }
  const configFile = path.join(root, 'openspec/config.yaml');
  if (!exists(configFile) || !has(fs.readFileSync(configFile, 'utf8'), 'Change cardinality')) {
    errors.push('openspec/config.yaml missing Change cardinality');
  }
  if (!exists(path.join(root, 'docs/00-index.md'))) errors.push('missing docs/00-index.md');
  if (!exists(path.join(root, 'docs/evaluation.md'))) errors.push('missing docs/evaluation.md');
  return { ok: errors.length === 0, errors };
}
