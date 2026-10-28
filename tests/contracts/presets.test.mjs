import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const preset = (role) => fs.readFileSync(path.join(root, `packages/bizsim-pack/presets/${role}/preset.patch.yml`), 'utf8');

test('only the Lead has the web tool face', () => {
  assert.doesNotMatch(preset('analyst'), /dsh-tool-web/, 'analyst must request research through the Lead');
  assert.doesNotMatch(preset('critic'), /dsh-tool-web/, 'critic must request research through the Lead');
  assert.match(preset('lead'), /dsh-tool-web/, 'the Lead owns the approved batch');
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
