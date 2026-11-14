import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseDocument } from '../../../packages/bizsim-pack/src/lib/document.mjs';
import { sectionTable } from '../../../packages/bizsim-pack/src/lib/md.mjs';
import { at } from '../../helpers/paths.mjs';

const DIR = at('tests/fixtures/grammar');
const EXPECT = /<!--\s*expect:\s*(G\d+)(?:\s+"([^"]+)")?\s*-->/;

function markdown(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => path.join(dir, name));
}

function artifacts(kind) {
  return fs.readdirSync(DIR)
    .filter((name) => fs.statSync(path.join(DIR, name)).isDirectory())
    .sort()
    .flatMap((artifact) => markdown(path.join(DIR, artifact, kind)));
}

test('every valid document parses and reads without a grammar issue', () => {
  const files = artifacts('valid');
  assert.ok(files.length >= 3, 'the corpus needs at least one valid document per artifact');
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const doc = parseDocument(text);
    assert.deepEqual(doc.issues, [], `${path.basename(file)}: unexpected document issue`);
    assert.deepEqual(doc.headerIssues, [], `${path.basename(file)}: unexpected header issue`);
    for (const section of doc.sections) {
      assert.deepEqual(section.tableIssues, [], `${path.basename(file)}: ${section.name} has a table issue`);
      if (section.tables.length > 0) sectionTable(text, section.name);
    }
  }
});

test('every invalid document fails with the rule id it declares', () => {
  const files = artifacts('invalid');
  assert.ok(files.length >= 6, 'the corpus needs one document per rejection rule');
  const seen = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const directive = text.match(EXPECT);
    assert.ok(directive, `${path.basename(file)}: missing <!-- expect: Gnn -->`);
    const [, rule, section] = directive;
    seen.add(rule);
    if (section) {
      assert.throws(() => sectionTable(text, section), (error) => {
        assert.equal(error.rule, rule, `${path.basename(file)}: ${error.message}`);
        return true;
      }, `${path.basename(file)}: expected ${rule} for "${section}"`);
      continue;
    }
    const doc = parseDocument(text);
    const issues = [...doc.issues, ...doc.headerIssues];
    assert.ok(issues.some((issue) => issue.rule === rule), `${path.basename(file)}: expected ${rule}, got ${issues.map((i) => i.rule).join(',') || 'none'}`);
  }
  for (const rule of ['G4', 'G8', 'G11', 'G12', 'G13', 'G15']) {
    assert.ok(seen.has(rule), `the corpus has no document for ${rule}`);
  }
});
