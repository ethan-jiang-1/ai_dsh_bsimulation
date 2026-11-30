import fs from 'node:fs';
import path from 'node:path';
import { discoverSpecFiles, exists, has } from './lib.mjs';

const CAPABILITY_ID = /^`([a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*)`$/;

/**
 * Parse the first Markdown table under `## Capability Catalog` in
 * `openspec/CAPABILITIES.md` (before any `### ` heading or fenced code block).
 * Detects table mode from the header row:
 * - 5-column Capability Catalog (`| Capability | Domain | Purpose | Keywords | Not in scope |`):
 *   requires 5 non-empty cells and a valid backticked capability path in col 0.
 * - Legacy 2-column form (`| Behavior | Capability |`):
 *   requires 2 non-empty cells and a valid backticked capability path in col 1.
 * Rejects malformed/truncated/blank/duplicate rows instead of silently skipping them.
 */
function parseCapabilityCatalog(guide) {
  const start = guide.search(/^##\s+Capability Catalog\b/m);
  if (start < 0) return { found: false, rows: [], errors: [] };
  const after = guide.slice(start).replace(/^##\s+Capability Catalog[^\n]*\n?/, '');
  const end = after.search(/^#{2,3}\s+/m);
  const block = end >= 0 ? after.slice(0, end) : after;

  const lines = [];
  let inFence = false;
  for (const raw of block.split('\n')) {
    const trimmed = raw.trim();
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) lines.push(trimmed);
  }

  const tableLines = [];
  let collecting = false;
  for (const line of lines) {
    if (line.startsWith('|')) {
      collecting = true;
      tableLines.push(line);
    } else if (collecting) {
      break;
    }
  }
  if (tableLines.length < 2) return { found: false, rows: [], errors: [] };

  const splitRow = (line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const header = splitRow(tableLines[0]);
  const delim = splitRow(tableLines[1]);
  if (delim.length !== header.length || !delim.every((cell) => /^:?-{3,}:?$/.test(cell))) {
    return { found: true, rows: [], errors: ['CAPABILITIES.md capability table has a malformed delimiter row'] };
  }

  let mode = null;
  if (header.length === 5 && /^capability$/i.test(header[0])) mode = 'catalog5';
  else if (header.length === 2 && /^capability$/i.test(header[1])) mode = 'legacy2';
  else {
    return {
      found: true,
      rows: [],
      errors: [`CAPABILITIES.md capability table has unsupported header shape (${header.length} columns)`],
    };
  }

  const rows = [];
  const seen = new Set();
  const errors = [];
  for (const line of tableLines.slice(2)) {
    const cells = splitRow(line);
    if (cells.length !== header.length) {
      errors.push(`CAPABILITIES.md capability table row has ${cells.length} column(s), expected ${header.length}: ${line}`);
      continue;
    }
    if (cells.some((cell) => cell === '')) {
      errors.push(`CAPABILITIES.md capability table row has an empty cell: ${line}`);
      continue;
    }
    const capCell = mode === 'catalog5' ? cells[0] : cells[1];
    const match = capCell.match(CAPABILITY_ID);
    if (!match) {
      errors.push(`CAPABILITIES.md capability table row has invalid capability path "${capCell}": ${line}`);
      continue;
    }
    const capability = match[1];
    if (seen.has(capability)) {
      errors.push(`CAPABILITIES.md capability table repeats capability: ${capability}`);
      continue;
    }
    seen.add(capability);
    rows.push(capability);
  }
  return { found: true, rows, errors };
}

function capabilitySpecs(root, specsDir) {
  const capabilities = new Set();
  for (const entry of discoverSpecFiles(specsDir)) capabilities.add(entry.capability);
  const changesDir = path.join(root, 'openspec/changes');
  if (exists(changesDir)) {
    for (const name of fs.readdirSync(changesDir)) {
      if (name === 'archive' || name.startsWith('.')) continue;
      const changeDir = path.join(changesDir, name);
      if (!fs.statSync(changeDir).isDirectory()) continue;
      for (const entry of discoverSpecFiles(path.join(changeDir, 'specs'))) capabilities.add(entry.capability);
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
      const guideFile = path.join(root, 'openspec/CAPABILITIES.md');
      if (!exists(guideFile)) {
        errors.push('missing openspec/CAPABILITIES.md');
      } else {
        const catalog = parseCapabilityCatalog(fs.readFileSync(guideFile, 'utf8'));
        if (!catalog.found) {
          errors.push('CAPABILITIES.md capability table not found');
        } else {
          for (const err of catalog.errors) errors.push(err);
          const rowSet = new Set(catalog.rows);
          const specSet = new Set(capabilitySpecs(root, specsDir));
          for (const capability of rowSet) {
            if (!specSet.has(capability)) errors.push(`capability map names ${capability} but no openspec/specs/${capability}/spec.md or active delta exists`);
          }
          for (const capability of specSet) {
            if (!rowSet.has(capability)) errors.push(`CAPABILITIES.md capability map missing: ${capability}`);
          }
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
