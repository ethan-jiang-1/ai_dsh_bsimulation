import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function repoRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

function exists(p) {
  return fs.existsSync(p);
}

function has(text, needle) {
  return String(text).includes(needle);
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function walk(dir, out = []) {
  if (!exists(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'runs' || entry.name === 'runtime' || entry.name === '_dist') continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

export function checkRoot(root) {
  const errors = [];
  const files = [
    'AGENTS.md',
    'README.md',
    'CONTEXT-MAP.md',
    'package.json',
    'pnpm-workspace.yaml',
    'tsconfig.json',
    '.gitignore',
    'dev/env.sh',
    'checks/verify/verify.mjs',
  ];
  for (const rel of files) if (!exists(path.join(root, rel))) errors.push(`missing ${rel}`);
  if (exists(path.join(root, 'notes'))) errors.push('notes/ exists (removed by D6)');
  if (exists(path.join(root, '_backlog/plans'))) errors.push('_backlog/plans/ exists (removed by D6)');
  return { ok: errors.length === 0, errors };
}

export function checkVendor(root) {
  const errors = [];
  const manifestPath = path.join(root, 'vendor/MANIFEST.json');
  if (!exists(manifestPath)) return { ok: false, errors: ['missing vendor/MANIFEST.json'] };
  const manifest = readJson(manifestPath);
  for (const key of ['mode', 'path', 'url', 'tag', 'commit']) {
    if (!(key in manifest)) errors.push(`vendor/MANIFEST.json missing ${key}`);
  }
  if (manifest.mode !== 'submodule') errors.push(`vendor mode must be submodule, got ${manifest.mode}`);
  if (manifest.tag !== 'dsh-v0.2.1-rc.2') errors.push(`unexpected vendor tag: ${manifest.tag}`);

  const modules = path.join(root, '.gitmodules');
  if (!exists(modules)) {
    errors.push('missing .gitmodules (vendor/dsh must be a submodule)');
  } else {
    const text = fs.readFileSync(modules, 'utf8');
    if (!text.includes('path = vendor/dsh')) errors.push('.gitmodules missing path = vendor/dsh');
    if (!text.includes(manifest.url)) errors.push('.gitmodules URL does not match MANIFEST.json');
  }

  try {
    const staged = git(root, ['ls-files', '--stage', '--', 'vendor/dsh']);
    if (!/^160000 [a-f0-9]{40} 0\tvendor\/dsh$/m.test(staged)) {
      errors.push('vendor/dsh is not a gitlink (expected mode 160000)');
    }
  } catch (error) {
    errors.push(`git ls-files vendor/dsh failed: ${error.message}`);
  }

  if (!exists(path.join(root, 'vendor/dsh/packages'))) {
    errors.push('vendor/dsh is not initialized; run git submodule update --init --recursive');
  } else {
    try {
      const head = git(path.join(root, 'vendor/dsh'), ['rev-parse', 'HEAD']);
      if (head !== manifest.commit) errors.push(`submodule HEAD ${head} != MANIFEST commit ${manifest.commit}`);
    } catch (error) {
      errors.push(`submodule HEAD check failed: ${error.message}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkPack(root) {
  const errors = [];
  const pack = path.join(root, 'packages/bizsim-pack');
  const manifestPath = path.join(pack, 'package.json');
  if (!exists(manifestPath)) return { ok: false, errors: ['missing packages/bizsim-pack/package.json'] };
  const manifest = readJson(manifestPath);
  const patches = manifest?.dsh?.bundle?.patch;
  if (!Array.isArray(patches) || patches.length === 0) errors.push('dsh.bundle.patch missing or empty');
  for (const rel of patches ?? []) {
    if (!exists(path.join(pack, rel))) errors.push(`bundle patch missing: ${rel}`);
  }
  const compat = manifest?.dsh?.compatibility?.dshReleases;
  if (!Array.isArray(compat) || !compat.includes('dsh-v0.2.1-rc.2')) {
    errors.push('dsh.compatibility.dshReleases must include dsh-v0.2.1-rc.2');
  }
  for (const key of ['@deepseek-ai/dsh-agent-preset', '@deepseek-ai/dsh-tool-subagent', '@deepseek-ai/dsh-tool-present']) {
    if (!manifest?.peerDependencies?.[key]) errors.push(`peerDependencies missing ${key}`);
  }
  const presets = path.join(pack, 'presets');
  if (!exists(presets)) {
    errors.push('presets/ missing');
  } else {
    for (const role of fs.readdirSync(presets)) {
      const dir = path.join(presets, role);
      if (!fs.statSync(dir).isDirectory()) continue;
      if (!exists(path.join(dir, 'agent.cordis.yml'))) errors.push(`preset ${role} missing agent.cordis.yml`);
      const skills = path.join(dir, 'skills');
      if (!exists(skills)) {
        errors.push(`preset ${role} missing skills/`);
        continue;
      }
      const skillDirs = fs.readdirSync(skills).filter((n) => fs.statSync(path.join(skills, n)).isDirectory());
      if (skillDirs.length === 0) errors.push(`preset ${role} has no skill`);
      for (const skill of skillDirs) {
        const file = path.join(skills, skill, 'SKILL.md');
        if (!exists(file)) {
          errors.push(`preset ${role} skill ${skill} missing SKILL.md`);
          continue;
        }
        const text = fs.readFileSync(file, 'utf8');
        if (!text.startsWith('---\n') || !new RegExp(`^name:\\s*${skill}$`, 'm').test(text)) {
          errors.push(`${role}/${skill}/SKILL.md frontmatter name mismatch`);
        }
        if (!/^description:\s*Use /m.test(text)) {
          errors.push(`${role}/${skill}/SKILL.md description must start with "Use "`);
        }
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkWorkspace(root) {
  const errors = [];
  const ws = path.join(root, 'packages/bizsim-pack/workspace');
  for (const rel of ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md']) {
    if (!exists(path.join(ws, rel))) errors.push(`missing workspace/${rel}`);
  }
  const tpl = path.join(ws, 'templates/run');
  const required = [
    'RUN.md',
    'state.json',
    'CURRENT.md',
    'input/BP.md',
    'basis/BASIS.md',
    'basis/basis.json',
    'scenarios/SCENARIOS.md',
    'scenarios/model.json',
    'assessment/ASSESSMENT.md',
    'assessment/DECISIONS.md',
    'decisions/DECISIONS.md',
    'logs/checks.md',
    'journal.md',
    'human/FEEDBACK.md',
    'panel/RUBRIC.md',
    'panel/brief.md',
    'panel/verdict.template.json',
    'pev/a/PLAN.template.md',
    'pev/a/EXECUTE.template.md',
    'pev/a/VALIDATE.template.md',
    'pev/a/DISPOSITION.template.md',
    'candidates/CANDIDATE.template.md',
    'deliverables/FINAL.template.md',
  ];
  for (const rel of required) if (!exists(path.join(tpl, rel))) errors.push(`missing run template ${rel}`);
  if (exists(path.join(tpl, 'deliverables/FINAL.md'))) errors.push('run template must not contain FINAL.md');
  return { ok: errors.length === 0, errors };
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
  }
  const issueReadme = path.join(root, '_backlog/issues/README.md');
  if (!exists(issueReadme) || !has(fs.readFileSync(issueReadme, 'utf8'), 'Change map')) {
    errors.push('_backlog/issues/README.md missing Change map');
  }
  const proposalTemplate = path.join(root, 'openspec/templates/proposal-template.md');
  if (!exists(proposalTemplate) || !has(fs.readFileSync(proposalTemplate, 'utf8'), 'Decomposition')) {
    errors.push('openspec/templates/proposal-template.md missing Decomposition');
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

export function checkHostBoundary(root) {
  const errors = [];
  const pack = path.join(root, 'packages/bizsim-pack');
  for (const file of walk(pack)) {
    if (!/\.(mjs|js|ts|tsx)$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*vendor\/dsh/.test(text) || /import\s*\(['"][^'"]*vendor\/dsh/.test(text)) {
      errors.push(`${path.relative(root, file)} imports vendor/dsh internals`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkDocsLinks(root) {
  const errors = [];
  const roots = ['README.md', 'AGENTS.md', 'CONTEXT-MAP.md', 'docs', '_backlog/README.md', '_backlog/methods', 'openspec', 'packages/bizsim-pack/workspace'];
  const files = [];
  for (const rel of roots) {
    const p = path.join(root, rel);
    if (!exists(p)) continue;
    if (fs.statSync(p).isDirectory()) walk(p, files);
    else files.push(p);
  }
  for (const file of files) {
    if (!file.endsWith('.md')) continue;
    const text = fs.readFileSync(file, 'utf8');
    const re = /\]\(([^)]+)\)/g;
    let match;
    while ((match = re.exec(text))) {
      const target = match[1].split('#')[0];
      if (!target || /^(https?:|mailto:)/.test(target) || target.includes('{{')) continue;
      const resolved = path.resolve(path.dirname(file), target);
      if (!exists(resolved)) errors.push(`${path.relative(root, file)} -> missing ${target}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function checkOpenSpecVersion(root) {
  const errors = [];
  const warnings = [];
  try {
    const out = execFileSync('openspec', ['--version'], { cwd: root, encoding: 'utf8' }).trim();
    if (!out.startsWith('1.14.')) warnings.push(`openspec version ${out} (expected 1.14.x)`);
  } catch {
    warnings.push('openspec CLI not found; OpenSpec version check skipped');
  }
  return { ok: errors.length === 0, errors, warnings };
}


export function checkDevIsolation(root) {
  const errors = [];
  const envFile = path.join(root, 'dev/env.sh');
  if (!exists(envFile)) {
    errors.push('missing dev/env.sh');
  } else {
    const env = fs.readFileSync(envFile, 'utf8');
    if (!env.includes('DSH_HOME') || !env.includes('runtime/harness-home')) {
      errors.push('dev/env.sh does not force DSH_HOME to runtime/harness-home');
    }
  }
  const guide = path.join(root, 'docs/guides/63-dev-environment.md');
  if (!exists(guide)) errors.push('missing docs/guides/63-dev-environment.md');
  const agents = path.join(root, 'AGENTS.md');
  if (!exists(agents) || !has(fs.readFileSync(agents, 'utf8'), 'Isolated dev home')) {
    errors.push('AGENTS.md missing Isolated dev home rule');
  }
  const readme = path.join(root, 'dev/README.md');
  if (!exists(readme) || !has(fs.readFileSync(readme, 'utf8'), 'Isolation contract')) {
    errors.push('dev/README.md missing Isolation contract');
  }
  const pkg = readJson(path.join(root, 'package.json'));
  const dshScript = pkg.scripts?.dsh ?? '';
  if (!dshScript.includes('vendor/dsh')) errors.push('package.json dsh script does not use vendor/dsh');
  const codeFiles = ['dev', 'probes', 'checks'].flatMap((dir) => walk(path.join(root, dir)))
    .filter((file) => /\.(sh|mjs|js|ts)$/.test(file));
  // Build the forbidden literals by concatenation so this gate does not match itself.
  const globalHome = ['~', '.dsh'].join('/');
  const homeHome = ['$HOME', '.dsh'].join('/');
  const globalPort = ['--port', '3080'].join(' ');
  for (const file of codeFiles) {
    const lines = fs.readFileSync(file, 'utf8').split('\n')
      .filter((line) => !line.trim().startsWith('#'));
    for (const line of lines) {
      if (line.includes(globalHome) || line.includes(homeHome)) {
        errors.push(`${path.relative(root, file)} references the global home`);
        break;
      }
      if (line.includes(globalPort)) {
        errors.push(`${path.relative(root, file)} binds the global GUI port 3080`);
        break;
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function runAllGates(root = repoRoot()) {
  const gates = [
    ['root', checkRoot],
    ['vendor', checkVendor],
    ['pack', checkPack],
    ['workspace', checkWorkspace],
    ['process', checkProcess],
    ['dev-isolation', checkDevIsolation],
    ['host-boundary', checkHostBoundary],
    ['docs-links', checkDocsLinks],
    ['openspec-version', checkOpenSpecVersion],
  ];
  const results = gates.map(([name, fn]) => ({ name, ...fn(root) }));
  const errors = results.flatMap((r) => r.errors.map((e) => `${r.name}: ${e}`));
  const warnings = results.flatMap((r) => (r.warnings ?? []).map((w) => `${r.name}: ${w}`));
  return { ok: errors.length === 0, results, errors, warnings };
}
