import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHASES, TRANSITIONS } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { V9_FINAL_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/final.mjs';
import { TABLES } from '../../packages/bizsim-pack/src/lib/gates/plan.mjs';
import { FRAME_SECTIONS, FRAME_TABLES, FRAME_POSTURE_SECTION } from '../../packages/bizsim-pack/src/lib/gates/frame.mjs';
import { PANEL_REPORTS } from '../../packages/bizsim-pack/src/lib/gates/panel.mjs';
import { REQUIRED_COLUMNS, BASIS_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/basis.mjs';
import { GATES } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { COMMANDS } from '../../packages/bizsim-pack/scripts/bsim/cli.mjs';
import { parseDocument, findSection } from '../../packages/bizsim-pack/src/lib/document.mjs';

/**
 * A machine-derived cross-carrier contract: the shipped Lead skills must name an
 * `advance --to <phase>` for every phase the state model can reach, every
 * scaffolded template must declare the exact sections its gate requires, all 5
 * presets enforce role tool isolation, and all 11 skills + scaffold manuals
 * reference only real registered CLI commands and gates. No per-bug regex here —
 * every constant is imported from its gate/state/CLI owner.
 */
const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PRESETS_DIR = path.join(ROOT, 'packages/bizsim-pack/presets');
const LEAD_SKILLS = path.join(PRESETS_DIR, 'lead/skills');
const SCAFFOLD_DIR = path.join(ROOT, 'packages/bizsim-pack/scaffold');
const REGISTERED_COMMANDS = new Set([...Object.keys(COMMANDS), 'help']);
const REGISTERED_GATES = new Set(GATES);
const WORKER_ROLES = ['analyst', 'critic', 'panelist', 'validator'];
const FORBIDDEN_WORKER_TOOLS = [
  'dsh-tool-bash',
  'dsh-tool-web',
  'dsh-tool-ask-user',
  'dsh-tool-present',
  'dsh-tool-goal',
  'dsh-tool-subagent',
  'dsh-tool-subagent-control',
];
const REPO_LEAK_RE = /\b(?:openspec\/|_backlog\/|vendor\/dsh\b|checks\/gates\/|packages\/bizsim-pack\/)/g;

function walkMarkdown(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMarkdown(abs));
    else if (entry.name.endsWith('.md')) out.push(abs);
  }
  return out.sort();
}

function findForbiddenWorkerTools(text) {
  return FORBIDDEN_WORKER_TOOLS.filter((tool) => new RegExp(`@deepseek-ai/${tool}(?![a-z0-9-])`).exec(text) !== null);
}

function extractGates(text) {
  const gates = [];
  for (const match of text.matchAll(/--gate(?:\s+|=)(?:<([^>]+)>|`([^`]+)`|([A-Za-z][A-Za-z0-9_./-]*))/g)) {
    const isPlaceholderGroup = match[1] !== undefined;
    const raw = match[1] ?? match[2] ?? match[3];
    for (const token of raw.split('|')) {
      const clean = token.trim();
      if (!clean) continue;
      if (isPlaceholderGroup && (clean === 'gate' || clean === 'name')) continue;
      gates.push(clean);
    }
  }
  return [...new Set(gates)];
}

function auditCarrierText(text, { allowCli = true } = {}) {
  const cmds = [...new Set([...text.matchAll(/(?:\.\/bin\/|\bbin\\|\b)(?:bsim\.cmd|bsim)\s+([A-Za-z][A-Za-z0-9_.-]*)/g)].map((m) => m[1]))];
  const badCommands = cmds.filter((cmd) => !REGISTERED_COMMANDS.has(cmd));
  const disallowedCli = allowCli
    ? []
    : [...new Set([...cmds, ...[...text.matchAll(/\b(?:bsim\.cmd|bsim)\b|scripts\/bsim\/cli\.mjs/g)].map((m) => m[0])])];
  const badGates = extractGates(text).filter((gate) => !REGISTERED_GATES.has(gate));
  const repoLeaks = [...new Set([...text.matchAll(REPO_LEAK_RE)].map((m) => m[0]))];
  return { badCommands, badGates, disallowedCli, repoLeaks };
}

function readShipped(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function leadSkillText() {
  return fs.readdirSync(LEAD_SKILLS)
    .map((name) => fs.readFileSync(path.join(LEAD_SKILLS, name, 'SKILL.md'), 'utf8'))
    .join('\n');
}

function advanceTargets() {
  const targets = new Set();
  for (const match of leadSkillText().matchAll(/\badvance\s+(?:<run>|[^\s]+)\s+--to\s+([a-z_]+)/g)) {
    targets.add(match[1]);
  }
  return targets;
}

/** The section names a heading resolves to under the grammar's normalisation. */
function sectionsOf(text) {
  const doc = parseDocument(text);
  return new Set(doc.sections.map((section) => section.normalized));
}

test('every phase reachable from the state model is reachable from a shipped Lead skill', () => {
  const reachable = new Set();
  for (const from of PHASES) {
    for (const to of TRANSITIONS[from] ?? []) reachable.add(to);
  }
  const targets = advanceTargets();
  const missing = [...reachable].filter((phase) => !targets.has(phase)).sort();
  assert.deepEqual(missing, [], 'a non-terminal phase has no advance --to in the shipped Lead skills');
});

test('the FINAL template declares the exact v9 sections the final gate requires', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const section of V9_FINAL_SECTIONS) {
    assert.ok(findSection(doc, section), `FINAL.template.md lacks ## ${section}`);
  }
});

test('the candidate plan template declares every plan-gate table and the objective section', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/candidates/CANDIDATE.template.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const heading of [...Object.keys(TABLES), 'Objective And Boundary']) {
    assert.ok(findSection(doc, heading), `CANDIDATE.template.md lacks ## ${heading}`);
  }
});

test('the frame template declares every frame-gate section and table', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const heading of [...FRAME_SECTIONS, ...FRAME_TABLES.map((entry) => entry.heading), FRAME_POSTURE_SECTION]) {
    assert.ok(findSection(doc, heading), `GOAL.md lacks ## ${heading}`);
  }
});

test('the panel template declares every panel report section', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const report of PANEL_REPORTS) {
    assert.ok(findSection(doc, report), `PANEL.md lacks the ${report} report`);
  }
});

test('the basis skill names every required column and section the basis gate requires', () => {
  const skill = readShipped('packages/bizsim-pack/presets/lead/skills/basis/SKILL.md');
  for (const column of REQUIRED_COLUMNS) {
    assert.match(skill, new RegExp(column.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `basis SKILL.md lacks ${column}`);
  }
  for (const section of BASIS_SECTIONS) {
    assert.match(skill, new RegExp(section.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `basis SKILL.md lacks ${section}`);
  }
});

test('the scaffolded templates and skills parse without grammar issues', () => {
  const docs = [
    ...fs.readdirSync(LEAD_SKILLS).map((name) => `packages/bizsim-pack/presets/lead/skills/${name}/SKILL.md`),
    'packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md',
    'packages/bizsim-pack/scaffold/templates/run/candidates/CANDIDATE.template.md',
    'packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md',
    'packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md',
    'packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md',
    'packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md',
  ];
  for (const rel of docs) {
    const issues = parseDocument(readShipped(rel)).issues;
    assert.deepEqual(issues, [], `${rel} has grammar issues: ${issues.map((issue) => issue.rule).join(', ')}`);
  }
});

test('all five presets enforce worker tool isolation, one-way messaging, and validator EXECUTE isolation', () => {
  const roles = fs.readdirSync(PRESETS_DIR).sort();
  assert.deepEqual(roles, ['analyst', 'critic', 'lead', 'panelist', 'validator']);

  const lead = readShipped('packages/bizsim-pack/presets/lead/preset.patch.yml');
  for (const tool of ['dsh-tool-bash', 'dsh-tool-web', 'dsh-tool-ask-user', 'dsh-tool-present', 'dsh-tool-goal', 'dsh-tool-subagent-control']) {
    assert.match(lead, new RegExp(`@deepseek-ai/${tool}\\b`), `lead preset must mount ${tool}`);
  }

  for (const role of WORKER_ROLES) {
    const raw = readShipped(`packages/bizsim-pack/presets/${role}/preset.patch.yml`);
    assert.match(raw, /@deepseek-ai\/dsh-tool-fs\b/, `${role} must mount dsh-tool-fs`);
    assert.match(raw, /@deepseek-ai\/dsh-tool-skill\b/, `${role} must mount dsh-tool-skill`);
    assert.deepEqual(findForbiddenWorkerTools(raw), [], `${role} must not mount shell/web/HITL/goal/subagent tools`);
  }

  const validatorPreset = readShipped('packages/bizsim-pack/presets/validator/preset.patch.yml');
  const validatorSkill = readShipped('packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md');
  for (const [label, text] of [['validator preset', validatorPreset], ['pev-validate skill', validatorSkill]]) {
    assert.match(text, /VALIDATE\.md/, `${label} must own VALIDATE.md output`);
    assert.match(text, /(?:不可读|Do not read)[^\n]*EXECUTE\.md/i, `${label} must forbid reading EXECUTE.md`);
    assert.match(text, /(?:不改被验证的产物|Do not modify the validated artifact)/i, `${label} must forbid altering validated artifacts`);
  }

  const simulateSkill = readShipped('packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md');
  const ops = readShipped('packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md');
  for (const [label, text] of [['simulate/SKILL.md', simulateSkill], ['OPERATIONS.md', ops]]) {
    assert.match(text, /send_message.*one-way|one-way.*send_message|Lead-only.*send_message/i, `${label} must declare one-way send_message`);
    assert.match(text, /(?:instead of|without|forbid|no|never|do not|don't)[^\n]*sleep/i, `${label} must forbid bash sleep polling`);
  }

  // Negative falsifier: adding shell or subagent-control to a worker preset must fail.
  assert.deepEqual(
    findForbiddenWorkerTools("name: '@deepseek-ai/dsh-tool-bash'\nname: '@deepseek-ai/dsh-tool-subagent-control'"),
    ['dsh-tool-bash', 'dsh-tool-subagent-control'],
  );
});

test('all eleven skills and shipped scaffold manuals align with registered CLI commands, gates, and stay self-contained', () => {
  const skills = walkMarkdown(PRESETS_DIR).filter((file) => path.basename(file) === 'SKILL.md');
  assert.equal(skills.length, 11, `expected 11 shipped skills across 5 presets, found ${skills.length}`);

  for (const file of skills) {
    const rel = path.relative(ROOT, file);
    const isLead = rel.includes('/presets/lead/skills/');
    const audit = auditCarrierText(fs.readFileSync(file, 'utf8'), { allowCli: isLead });
    assert.deepEqual(audit, { badCommands: [], badGates: [], disallowedCli: [], repoLeaks: [] }, `${rel} failed carrier audit`);
  }

  const scaffoldDocs = walkMarkdown(SCAFFOLD_DIR);
  assert.ok(scaffoldDocs.length >= 30, `expected full scaffold markdown set, found ${scaffoldDocs.length}`);
  for (const file of scaffoldDocs) {
    const rel = path.relative(ROOT, file);
    const audit = auditCarrierText(fs.readFileSync(file, 'utf8'), { allowCli: true });
    assert.deepEqual(audit, { badCommands: [], badGates: [], disallowedCli: [], repoLeaks: [] }, `${rel} failed scaffold self-containment audit`);
  }

  // Negative falsifier: unknown gate, truncated/equals/backtick gate, unknown/truncated CLI command, repo leak, or worker CLI invocation must go red.
  assert.deepEqual(auditCarrierText('Run ./bin/bsim check <run> --gate bogus_gate').badGates, ['bogus_gate']);
  assert.deepEqual(auditCarrierText('Run ./bin/bsim check <run> --gate=bogus_gate --gate frame.bad').badGates, ['bogus_gate', 'frame.bad']);
  assert.deepEqual(auditCarrierText('Run ./bin/bsim bogus-cmd <run> && bin\\bsim.cmd check_bad <run>').badCommands, ['bogus-cmd', 'check_bad']);
  assert.deepEqual(auditCarrierText('See openspec/specs/agent/orchestration/spec.md').repoLeaks, ['openspec/']);
  assert.ok(auditCarrierText('./bin/bsim status .', { allowCli: false }).disallowedCli.includes('status'));
  assert.ok(auditCarrierText('node "$BSIM_PACK/scripts/bsim/cli.mjs" status .', { allowCli: false }).disallowedCli.includes('scripts/bsim/cli.mjs'));
});

test('lead carriers and pinned replay schemas enforce five-line phase briefs and single-card human checkpoints', () => {
  const lead = readShipped('packages/bizsim-pack/presets/lead/preset.patch.yml');
  const comm = readShipped('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md');
  const pinnedPrompt = readShipped('snapshots/session/lead-short/system-prompt.expected.md');
  const pinnedSchemas = JSON.parse(readShipped('snapshots/session/lead-short/tool-schemas.expected.json')).initial.map((t) => t.name);

  assert.match(lead, /每个检查点一张决策卡/);
  assert.match(lead, /reference\/COMMUNICATION\.md/);
  assert.match(comm, /固定 5 行/);
  assert.match(comm, /三个检查点各一张 `ask_user_question` 卡/);
  for (const cp of ['### H0', '### H1', '### H2']) assert.ok(comm.includes(cp), `COMMUNICATION.md missing ${cp}`);
  assert.ok(pinnedSchemas.includes('ask_user_question'), 'pinned lead-short L2 tool schemas must expose ask_user_question');
  assert.match(pinnedPrompt, /每个检查点一张决策卡/, 'pinned lead-short L2 system prompt must carry single-card checkpoint rule');
});

test('lead preset and pinned replay schemas enforce one durable run goal that yields on pending human checkpoints', () => {
  const lead = readShipped('packages/bizsim-pack/presets/lead/preset.patch.yml');
  const pinnedPrompt = readShipped('snapshots/session/lead-short/system-prompt.expected.md');
  const pinnedSchemas = JSON.parse(readShipped('snapshots/session/lead-short/tool-schemas.expected.json')).initial.map((t) => t.name);

  assert.match(lead, /进入实质商业材料分析或立项时调用 `create_goal`/);
  assert.match(lead, /pending Ask 不推进、不写 state/);
  assert.match(lead, /update_goal complete/);
  for (const tool of ['create_goal', 'get_goal', 'update_goal', 'ask_user_question']) {
    assert.ok(pinnedSchemas.includes(tool), `pinned lead-short L2 tool schemas must expose ${tool}`);
  }
  assert.match(pinnedPrompt, /create_goal/, 'pinned lead-short L2 system prompt must carry durable goal rule');
  assert.match(pinnedPrompt, /pending Ask 不推进、不写 state/, 'pinned lead-short L2 system prompt must carry pending-Ask yield rule');
});
