import fs from 'node:fs';
import path from 'node:path';
import { exists, has } from './lib.mjs';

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
    if (exists(specsDir)) {
      for (const name of fs.readdirSync(specsDir)) {
        if (!fs.statSync(path.join(specsDir, name)).isDirectory()) continue;
        if (!method.includes(`\`${name}\``)) errors.push(`issues-to-openspec capability map missing: ${name}`);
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
  const specs = [
    'host-boundary',
    'run-protocol',
    'simulation-basis',
    'scenario-model',
    'expert-panel',
    'decision-brief',
  ];
  for (const spec of specs) {
    if (!exists(path.join(root, 'openspec/specs', spec, 'spec.md'))) errors.push(`missing openspec/specs/${spec}/spec.md`);
  }
  if (!exists(path.join(root, 'openspec/config.yaml'))) errors.push('missing openspec/config.yaml');
  if (!exists(path.join(root, 'docs/00-index.md'))) errors.push('missing docs/00-index.md');
  if (!exists(path.join(root, 'docs/evaluation.md'))) errors.push('missing docs/evaluation.md');
  return { ok: errors.length === 0, errors };
}
