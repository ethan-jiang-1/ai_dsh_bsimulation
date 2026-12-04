import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { surfaceOf } from '../../tools/evidence/surface.mjs';

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const preset = (role) => fs.readFileSync(path.join(root, `packages/bizsim-pack/presets/${role}/preset.patch.yml`), 'utf8');

test('only the Lead has the web tool face', () => {
  assert.doesNotMatch(preset('analyst'), /dsh-tool-web/, 'analyst must request research through the Lead');
  assert.doesNotMatch(preset('critic'), /dsh-tool-web/, 'critic must request research through the Lead');
  assert.match(preset('lead'), /dsh-tool-web/, 'the Lead owns the approved batch');
});

test('the Basis authorization is an independent root-Lead Ask', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/basis/SKILL.md'), 'utf8');
  const authorize = skill.slice(skill.indexOf('Authorize the material basis'));
  assert.match(authorize, /ask_user_question/, 'authorization must be one independent native Ask');
  assert.match(authorize, /digest/i, 'the Ask must show the current Basis digest');
  assert.match(authorize, /material summary|材料摘要/i, 'the Ask must show a material summary');
  assert.match(authorize, /pending|timed out|timeout|未答|超时/i, 'a pending or timed-out answer writes no row');
  assert.doesNotMatch(skill, /H0 card|与 H0 合并|merge.*H0/i);
});

test('every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback', () => {
  const templatesRun = path.join(root, 'packages/bizsim-pack/scaffold/templates/run');
  const shipped = (rel) => fs.existsSync(path.join(templatesRun, rel));
  const REFERENCE = /reference\/[A-Za-z0-9_./-]+/g;

  // Every shipped model-visible surface that names a `reference/...` file.
  const surfaces = [];
  for (const role of ['lead', 'analyst', 'critic', 'panelist', 'validator']) {
    surfaces.push({ where: `presets/${role}/preset.patch.yml`, text: preset(role), preCase: role === 'lead' });
  }
  const presetsDir = path.join(root, 'packages/bizsim-pack/presets');
  for (const role of fs.readdirSync(presetsDir)) {
    const skillsDir = path.join(presetsDir, role, 'skills');
    if (!fs.existsSync(skillsDir)) continue;
    for (const skill of fs.readdirSync(skillsDir)) {
      const file = path.join(skillsDir, skill, 'SKILL.md');
      if (fs.existsSync(file)) surfaces.push({ where: `presets/${role}/skills/${skill}/SKILL.md`, text: fs.readFileSync(file, 'utf8'), preCase: false });
    }
  }
  for (const name of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
    surfaces.push({ where: `scaffold/${name}`, text: fs.readFileSync(path.join(root, 'packages/bizsim-pack/scaffold', name), 'utf8'), preCase: false });
  }

  for (const surface of surfaces) {
    for (const line of surface.text.split('\n')) {
      for (const ref of line.match(REFERENCE) ?? []) {
        // The file must ship in the run templates `bsim init` copies into every case.
        assert.ok(shipped(ref), `${surface.where} names ${ref}, which is not shipped under scaffold/templates/run`);
        if (surface.preCase) {
          // H0 runs before any case exists: the same line must declare the
          // pointer as the run's file and name the pre-case fallback.
          assert.match(line, /建案后/, `${surface.where} must declare ${ref} as the run's file for after the case exists`);
          assert.match(line, /H0|start/, `${surface.where} must name the pre-case fallback for ${ref}`);
        }
      }
    }
  }
});

test('the start skill asks for missing BP material instead of scanning the filesystem', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8');
  // The missing-material branch (BUG-326): a manifest BP whose body files are
  // absent must name what is missing, ask the human for the files or explicit
  // paths (free-text input), and forbid scanning the host tree.
  assert.match(skill, /manifest/i, 'the start skill needs the missing-manifest trigger');
  assert.match(skill, /list (exactly )?what\s+is\s+missing|lists?\s+what\s+is\s+missing/i, 'the branch must name the missing items');
  assert.match(skill, /ask the human to attach the files or paste explicit paths|ask the human for the files or (explicit )?paths/i);
  assert.match(skill, /never scan the host tree|do not (search|scan) the (filesystem|host tree)/i);
});

test('the Lead injects the case compass and keeps the custom skill root', () => {
  const lead = preset('lead');
  assert.match(lead, /instructionFileCandidates:/);
  assert.match(lead, /- CURRENT\.md/);
  assert.match(lead, /- AGENTS\.md/);
  assert.match(lead, /includeDefaultRoots: false/);
  assert.match(lead, /bundledSkillDir:/);
  assert.doesNotMatch(lead, /customSkillDirs:/);
  assert.match(lead, /tool-skill/);
});

test('every skill frontmatter description is valid plain YAML', () => {
  const presets = path.join(root, 'packages/bizsim-pack/presets');
  const skillFiles = [];
  for (const role of fs.readdirSync(presets)) {
    const skills = path.join(presets, role, 'skills');
    if (!fs.existsSync(skills)) continue;
    for (const skill of fs.readdirSync(skills)) {
      const file = path.join(skills, skill, 'SKILL.md');
      if (fs.existsSync(file)) skillFiles.push(file);
    }
  }
  assert.ok(skillFiles.length >= 10, 'expected every preset skill file');
  for (const file of skillFiles) {
    const text = fs.readFileSync(file, 'utf8');
    const match = text.match(/^description:\s*(.+)$/m);
    assert.ok(match, `${file} has no description`);
    // An unquoted `: ` in a plain scalar makes YAML read a second mapping and
    // the filesystem provider silently drops the whole skill from the catalog.
    assert.equal(match[1].includes(': '), false, `${file} description has an unquoted colon`);
    assert.match(match[1], /^Use /, `${file} description must start with "Use "`);
  }
});

test('every preset bundledSkillDir resolves to a real skill root', () => {
  const presets = path.join(root, 'packages/bizsim-pack/presets');
  for (const role of fs.readdirSync(presets)) {
    const file = path.join(presets, role, 'preset.patch.yml');
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    assert.match(text, /includeDefaultRoots: false/, `${role} must keep the default roots closed`);
    const match = text.match(/bundledSkillDir:\s*!!js\s+"([^"]+)"/);
    assert.ok(match, `${role} has no bundledSkillDir !!js expression`);

    // The expression is anchored at the profile root, not at the patch file:
    // the bundle layer mounts at <profile>/ and the pack installs under
    // <profile>/node_modules/. A package rename must update both sides.
    const packName = JSON.parse(fs.readFileSync(path.join(root, 'packages/bizsim-pack/package.json'), 'utf8')).name;
    assert.ok(match[1].includes(`node_modules/${packName}/`), `${role} skill root must sit under node_modules/${packName}`);

    // Simulate an installed profile: the pack sits at node_modules/dsh-bizsim-pack.
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-catalog-${role}-`));
    try {
      const installed = path.join(profile, 'node_modules/dsh-bizsim-pack');
      const skills = path.join(presets, role, 'skills');
      fs.cpSync(skills, path.join(installed, 'presets', role, 'skills'), { recursive: true });
      const baseUrl = pathToFileURL(path.join(profile, 'cordis.patch.yml')).href;
      const resolved = new Function('baseUrl', `return (${match[1]});`)(baseUrl);
      assert.equal(path.basename(path.dirname(resolved)), role, `${role} resolved to ${resolved}`);
      assert.ok(fs.statSync(resolved).isDirectory(), `${role} bundled root is missing: ${resolved}`);
      const found = fs.readdirSync(resolved).filter((name) => fs.existsSync(path.join(resolved, name, 'SKILL.md')));
      assert.ok(found.length > 0, `${role} bundled root has no SKILL.md`);
    } finally {
      fs.rmSync(profile, { recursive: true, force: true });
    }
  }
});

test('the Lead mounts four fixed role tools and no team rows', () => {
  const bundle = fs.readFileSync(path.join(root, 'packages/bizsim-pack/cordis.patch.yml'), 'utf8');
  assert.doesNotMatch(bundle, /id: agent-team/);
  assert.doesNotMatch(bundle, /id: tool-agent-team/);
  const lead = preset('lead');
  for (const role of ['analyst', 'critic', 'panelist', 'validator']) {
    assert.match(
      lead,
      new RegExp(`id: tool-subagent-${role}[\\s\\S]*?toolName: ${role}[\\s\\S]*?agentPreset: ${role}`),
      `the Lead must mount a fixed ${role} tool`,
    );
  }
  assert.doesNotMatch(lead, /allowedAgentPresets/, 'no model-selected preset fallback');
  assert.doesNotMatch(lead, /^\s*- id: tool-subagent\s*$/m, 'no generic subagent tool');
  assert.match(lead, /id: tool-subagent-control/, 'the Lead must steer its children');
  assert.match(lead, /id: tool-subagent-list-agents/);
  assert.doesNotMatch(lead, /spawn_teammate/, 'the Lead prompt must not name a team tool');
});

test('every shipped brief carrier covers v9 and later', () => {
  const pack = path.join(root, 'packages/bizsim-pack');
  const walk = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(file));
      else if (/\.(md|ya?ml)$/.test(entry.name)) out.push(file);
    }
    return out;
  };
  const carriers = [
    ...walk(path.join(pack, 'presets')),
    ...walk(path.join(pack, 'scaffold')),
  ];
  // The structure gate starts requiring DECISION.json at v9; an equality here
  // silently skips the brief workflow for a later schema. Scan every shipped
  // carrier, not just the two that happened to regress.
  for (const file of carriers) {
    assert.doesNotMatch(
      fs.readFileSync(file, 'utf8'),
      /run_schema_version\s*:\s*\d+\b/,
      `${path.relative(root, file)} pins the brief workflow to one schema`,
    );
  }
  assert.ok(
    carriers.some((file) => /run_schema_version\s*>=\s*9|v9\+/.test(fs.readFileSync(file, 'utf8'))),
    'no shipped carrier states the v9+ brief workflow',
  );
  const bad = 'For a v9 case (`run_schema_version: 9`)';
  assert.throws(() => assert.doesNotMatch(bad, /run_schema_version\s*:\s*\d+\b/));
});

test('the candidate and deliver skills carry the set/retry/H2 contract', () => {
  const candidate = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md'), 'utf8');
  assert.match(candidate, /--candidates/, 'H1 confirmation records the complete set in one answer');
  assert.match(candidate, /unchanged comparison set|不变集合|原完整集合|exactly the same ids/, 'retry reconfirmation must keep membership unchanged');
  assert.match(candidate, /two retries|两次重试|两次 retry/, 'the per-candidate cap is stated');
  const deliver = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md'), 'utf8');
  assert.match(deliver, /validated/, 'candidate-route H2 is recorded only at validated');
  assert.match(deliver, /terminal-blocked|人工复核|另建新 case|new case/, 'exhaustion hands off to human review or a new case');
});

test('the simulate skill names the four PANEL.md sections', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md'), 'utf8');
  for (const heading of ['## Consensus', '## Dissent', '## Conditions', '## Unanswered']) {
    assert.match(skill, new RegExp(heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `simulate must name ${heading}`);
  }
});

test('presets define localized descriptions and avoid exposing internal worker presets without clear framing', () => {
  const expectedOrders = { lead: 0, analyst: 91, critic: 92, panelist: 93, validator: 94 };
  const jargon = /\b(?:PLAN|VALIDATE|PEV)\b|\b(?:lens|kill criteria|hooks|verdict)\b|work\s*文件/;
  for (const [role, expectedOrder] of Object.entries(expectedOrders)) {
    const raw = preset(role);
    const orderMatch = raw.match(/^\s{8}order:\s*(\d+)\s*$/m);
    assert.ok(orderMatch, `${role} preset must declare explicit order under config`);
    assert.equal(Number(orderMatch[1]), expectedOrder, `${role} order must avoid DSH built-in 1..4 interleaving`);

    const descMatch = raw.match(/^\s{8}description:\s*(.+)\s*$/m);
    assert.ok(descMatch, `${role} preset must declare a user-facing description`);
    const desc = descMatch[1].trim().replace(/^"(.*)"$/, '$1');
    assert.match(desc, /[A-Za-z]{3,}/, `${role} description must include English copy for non-ZH UIs`);
    assert.match(desc, /\p{Script=Han}/u, `${role} description must include Chinese copy for ZH UIs`);
    assert.doesNotMatch(desc, jargon, `${role} description must avoid internal workflow jargon`);
    if (role !== 'lead') {
      assert.match(desc, /Internal subagent/, `${role} description must mark internal subagent scope in English`);
      assert.match(desc, /内部子代理/, `${role} description must mark internal subagent scope in Chinese`);
    }
  }
});

test('assembled resident prompt surface stays within lead, total patch, and skill catalog byte ceilings', () => {
  const { sizes } = surfaceOf({ packRoot: path.join(root, 'packages/bizsim-pack') });
  assert.ok(
    sizes.presets.lead.patchBytes <= 6200,
    `lead preset patchBytes (${sizes.presets.lead.patchBytes}) exceeds resident budget 6200`,
  );
  assert.ok(
    sizes.totals.patchBytes <= 16500,
    `total preset patchBytes (${sizes.totals.patchBytes}) exceeds resident budget 16500`,
  );
  assert.ok(
    sizes.totals.skillCatalogBytes <= 2200,
    `total skillCatalogBytes (${sizes.totals.skillCatalogBytes}) exceeds resident budget 2200`,
  );
});

test('lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces', () => {
  const simulateSkill = fs.readFileSync(
    path.join(root, 'packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md'),
    'utf8',
  );
  const ops = fs.readFileSync(
    path.join(root, 'packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md'),
    'utf8',
  );
  for (const [label, text] of [['simulate/SKILL.md', simulateSkill], ['OPERATIONS.md', ops]]) {
    assert.match(text, /send_message.*one-way|one-way.*send_message|Lead-only.*send_message|children lack.*send_message/i, `${label} must clarify send_message is Lead-only/one-way`);
    assert.match(text, /sleep/i, `${label} must forbid bash sleep polling`);
    assert.match(text, /(lack|no).*bash|without.*shell|no shell/i, `${label} must state children lack bash shell`);
  }
  assert.match(simulateSkill, /route[\s\S]*VALIDATE|validator.*fix|ask.*validator/i);
});

test('the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout', () => {
  const lead = preset('lead');
  const row = lead.match(/- id: tool-ask-user\n[\s\S]*?timeout: ([^\n]+)/);
  assert.ok(row, 'the Lead must configure tool-ask-user with a timeout row');
  const timeout = Number(row[1].trim());
  assert.ok(Number.isInteger(timeout) && timeout > 0, `the ask budget must be a finite positive budget, got ${row[1].trim()}`);
  assert.match(lead, /mode: timed/, 'the ask tool must run in timed mode');
  assert.match(lead, /Ask 一律不传 `timeout`/, 'the persona must forbid per-call timeouts on asks');
  const start = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8');
  assert.match(start, /Never pass `timeout` to `ask_user_question`/, 'the H0 skill must forbid per-call timeouts on asks');
});

test('candidate skill orders candidate_selection decide at reviewed before advance to candidates', () => {
  const skill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md'), 'utf8');
  const route = skill.slice(skill.indexOf('## Route'));
  const decideIdx = route.indexOf('candidate_selection');
  const advanceIdx = route.indexOf('advance <run> --to candidates');
  assert.ok(decideIdx !== -1 && advanceIdx !== -1, 'Route must mention both candidate_selection and advance --to candidates');
  assert.ok(decideIdx < advanceIdx, 'Route must record candidate_selection decide at reviewed before advance --to candidates');
});

test('PEV-C templates pev-validate skill and candidate skill align comparison_round and Execution Readiness Summary', () => {
  const candidate = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md'), 'utf8');
  assert.match(candidate, /Execution Readiness Summary\b/, 'candidate SKILL.md must use exact ## Execution Readiness Summary heading');
  const pevcPlan = fs.readFileSync(path.join(root, 'packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/PLAN.template.md'), 'utf8');
  const pevcValidate = fs.readFileSync(path.join(root, 'packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md'), 'utf8');
  const pevValidateSkill = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md'), 'utf8');
  assert.match(pevcPlan, /^-\s*comparison_round:\s*</m, 'PEV-C PLAN.template.md must declare comparison_round header');
  assert.match(pevcValidate, /^-\s*comparison_round:\s*</m, 'PEV-C VALIDATE.template.md must declare comparison_round header');
  assert.match(pevValidateSkill, /comparison_round/, 'pev-validate SKILL.md must carry comparison_round forward into VALIDATE.md');
});

test('deliver skill requires explicit candidate flag for multi-member comparison sets and drops missing step 2b ref', () => {
  const deliver = fs.readFileSync(path.join(root, 'packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md'), 'utf8');
  assert.doesNotMatch(deliver, /step\s+2b\b/i, 'deliver SKILL.md must not cite missing step 2b');
  assert.doesNotMatch(deliver, /without a second `--candidate`/i, 'deliver SKILL.md must not advise omitting --candidate on multi-member sets');
  assert.match(deliver, /--candidate <id>/, 'deliver SKILL.md must document passing --candidate <id> for multi-member comparison sets');
});
