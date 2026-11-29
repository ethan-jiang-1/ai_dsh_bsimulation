import fs from 'node:fs';
import path from 'node:path';
import { exists, has } from './lib.mjs';

/**
 * Rows of the Step 2 capability table. The table is a process contract and
 * a gate input: a capability with no row, or a row with no spec/delta, is a hole.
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

function capabilitySpecs(root, specsDir) {
  const capabilities = new Set();
  const collect = (dir) => {
    if (!exists(dir)) return;
    for (const file of fs.readdirSync(dir, { recursive: true })) {
      if (!String(file).endsWith('spec.md')) continue;
      const capability = String(file).split(path.sep).slice(0, -1).join('/');
      if (capability) capabilities.add(capability);
    }
  };
  collect(specsDir);
  const changesDir = path.join(root, 'openspec/changes');
  if (exists(changesDir)) {
    for (const name of fs.readdirSync(changesDir)) {
      if (name === 'archive' || name.startsWith('.')) continue;
      const changeDir = path.join(changesDir, name);
      if (!fs.statSync(changeDir).isDirectory()) continue;
      collect(path.join(changeDir, 'specs'));
    }
  }
  return [...capabilities];
}

export function checkProcess(root) {
  const errors = [];
  for (const rel of ['_backlog/issues', '_backlog/bugs', '_backlog/research', 'openspec/methods', 'openspec/triggers.md', '_backlog/README.md', '_backlog/AGENTS.md', 'openspec/AGENTS.md']) {
    if (!exists(path.join(root, rel))) errors.push(`missing ${rel}`);
  }
  const upstream = path.join(root, '_backlog/AGENTS.md');
  if (exists(upstream)) {
    const text = fs.readFileSync(upstream, 'utf8');
    for (const needle of ['Five gates', '待落地', '修就绪', 'review']) {
      if (!has(text, needle)) errors.push(`_backlog/AGENTS.md missing: ${needle}`);
    }
  }
  const downstream = path.join(root, 'openspec/AGENTS.md');
  if (exists(downstream)) {
    const text = fs.readFileSync(downstream, 'utf8');
    for (const needle of ['Change lifecycle', 'proposed', 'archived', 'review']) {
      if (!has(text, needle)) errors.push(`openspec/AGENTS.md missing: ${needle}`);
    }
  }
  for (const template of ['issue.md', 'bug.md', 'research.md']) {
    if (!exists(path.join(root, 'tools/backlog/templates', template))) {
      errors.push(`missing tools/backlog/templates/${template}`);
    }
  }
  const budgets = [
    ['AGENTS.md', 100],
    ['_backlog/AGENTS.md', 55],
    ['openspec/AGENTS.md', 60],
  ];
  for (const [rel, budget] of budgets) {
    const file = path.join(root, rel);
    if (!exists(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').length;
    if (lines > budget) {
      errors.push(`${rel} has ${lines} non-empty lines (budget ${budget}); compress or raise the budget with a reason`);
    }
  }
  const methodFile = path.join(root, 'openspec/methods/issues-to-openspec.md');
  if (!exists(methodFile)) {
    errors.push('missing openspec/methods/issues-to-openspec.md');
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
        const specSet = new Set(capabilitySpecs(root, specsDir));
        for (const capability of rowSet) {
          if (!specSet.has(capability)) errors.push(`capability map names ${capability} but no openspec/specs/${capability}/spec.md or active delta exists`);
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
  if (!exists(path.join(root, 'docs/README.md'))) errors.push('missing docs/README.md');
  if (!exists(path.join(root, 'docs/engineering/evaluation.md'))) errors.push('missing docs/engineering/evaluation.md');
  return { ok: errors.length === 0, errors };
}
