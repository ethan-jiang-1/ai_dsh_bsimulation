#!/usr/bin/env node
/**
 * Scaffold an OpenSpec change with this repo's required shape.
 *
 *   node checks/openspec/new-change.mjs <change-id> --issue <card-id> [--count 1] [--no-spec]
 *
 * `openspec new change` creates the directory and `.openspec.yaml` from the
 * project schema (`openspec/schemas/bizsim/`), then stops; artifacts are written
 * by the agent. This wrapper creates through the CLI, renders the schema's own
 * templates, and resolves `source_issue` so the shape has one owner.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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

const cli = path.join(root, 'node_modules/.bin/openspec');
const schema = path.join(root, 'openspec/schemas/bizsim');
const template = (name) => fs.readFileSync(path.join(schema, 'templates', name), 'utf8');
const replacement = issue ? `\`${issue}\`` : 'none: no card (record why)';
const count = flag('--count', issue ? '1' : '0');

execFileSync(cli, ['new', 'change', changeId, '--schema', 'bizsim'], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });

const proposal = template('proposal.md')
  .replaceAll('<change-name>', changeId)
  .replaceAll('- source_issue:', `- source_issue: ${replacement}`)
  .replaceAll('change_count: 1', `change_count: ${count}`);

fs.mkdirSync(path.join(dir, 'specs'), { recursive: true });
fs.writeFileSync(path.join(dir, 'proposal.md'), proposal, 'utf8');
fs.writeFileSync(path.join(dir, 'design.md'), template('design.md'), 'utf8');
fs.writeFileSync(path.join(dir, 'tasks.md'), template('tasks.md'), 'utf8');
if (has('--no-spec')) fs.appendFileSync(path.join(dir, '.openspec.yaml'), 'skip_specs: true\n');

console.log(`created ${path.relative(root, dir)}`);
console.log(has('--no-spec')
  ? 'next: fill proposal/design/tasks; archive with --skip-specs'
  : `next: add specs/<capability>/spec.md, then node checks/verify/verify.mjs`);
