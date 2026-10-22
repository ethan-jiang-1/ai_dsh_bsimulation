#!/usr/bin/env node
/**
 * Scaffold an OpenSpec change with this repo's required shape.
 *
 *   node checks/openspec/new-change.mjs <change-id> --issue <card-id> [--count 1] [--no-spec]
 *
 * The `openspec new change` CLI renders the installed package's template, which
 * has none of the sections this repo requires (Decomposition, Change Focus,
 * Approval, Routing). This script reads `openspec/templates/` instead, so the
 * templates are the one owner of the shape.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../gates/lib.mjs';

const root = repoRoot();
const [changeId, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = rest.indexOf(name);
  return index >= 0 ? rest[index + 1] ?? fallback : fallback;
};
const has = (name) => rest.includes(name);

if (!changeId || changeId.startsWith('-')) {
  console.error('usage: node checks/openspec/new-change.mjs <change-id> --issue <card-id> [--count 1] [--no-spec]');
  process.exit(2);
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(changeId)) {
  console.error(`invalid change id: ${changeId} (use kebab-case)`);
  process.exit(2);
}
const issue = flag('--issue', null);
if (!issue && !has('--no-issue')) {
  console.error('missing --issue <card-id>; pass --no-issue only when no card exists');
  process.exit(2);
}

const dir = path.join(root, 'openspec/changes', changeId);
if (fs.existsSync(dir)) {
  console.error(`change already exists: ${path.relative(root, dir)}`);
  process.exit(2);
}

const template = (name) => fs.readFileSync(path.join(root, 'openspec/templates', name), 'utf8');
const replacement = issue ? `\`${issue}\`` : 'none: no card (record why)';
const count = flag('--count', issue ? '1' : '0');

const proposal = template('proposal-template.md')
  .replaceAll('<change-name>', changeId)
  .replaceAll('- source_issue:', `- source_issue: ${replacement}`)
  .replaceAll('change_count: 1', `change_count: ${count}`);

fs.mkdirSync(path.join(dir, 'specs'), { recursive: true });
fs.writeFileSync(path.join(dir, 'proposal.md'), proposal, 'utf8');
fs.writeFileSync(path.join(dir, 'design.md'), template('design-template.md'), 'utf8');
fs.writeFileSync(path.join(dir, 'tasks.md'), template('tasks-template.md'), 'utf8');
const metadata = ['schema: spec-driven', `created: ${new Date().toISOString().slice(0, 10)}`];
if (has('--no-spec')) metadata.push('skip_specs: true');
fs.writeFileSync(path.join(dir, '.openspec.yaml'), `${metadata.join('\n')}\n`, 'utf8');

console.log(`created ${path.relative(root, dir)}`);
console.log(has('--no-spec')
  ? 'next: fill proposal/design/tasks; archive with --skip-specs'
  : `next: add specs/<capability>/spec.md, then node checks/verify/verify.mjs`);
