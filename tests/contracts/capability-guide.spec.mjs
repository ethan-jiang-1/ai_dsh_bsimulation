import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverSpecFiles } from '../../checks/gates/lib.mjs';

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const GUIDE = path.join(root, 'openspec/CAPABILITIES.md');

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('the capability guide exists with its six blocks', () => {
  const text = fs.readFileSync(GUIDE, 'utf8');
  for (const heading of [
    '## The model in one sentence',
    '## Decision flow for a new change',
    '## Creating a capability',
    '## Capability Catalog',
    '## Daily iteration vs controlled rebaseline',
    '## Runtime enforcement vs human maintenance',
  ]) {
    assert.ok(text.includes(heading), `openspec/CAPABILITIES.md must have "${heading}"`);
  }
});

test('the new-capability procedure is complete: four signals, naming, domains, Purpose, same-change catalog row', () => {
  const text = fs.readFileSync(GUIDE, 'utf8');
  const procedure = text.split('## Creating a capability')[1]?.split(/^## /m)[0] ?? '';
  for (const phrase of [
    'observable',
    'independently',
    'kebab-case',
    'junk-drawer',
    'Purpose',
    'the same change',
  ]) {
    assert.ok(procedure.toLowerCase().includes(phrase.toLowerCase()), `the procedure must cover "${phrase}"`);
  }
});

test('the catalog table in the guide lists exactly the live spec capabilities', () => {
  const text = fs.readFileSync(GUIDE, 'utf8');
  const catalog = text.split('## Capability Catalog')[1]?.split(/^## /m)[0] ?? '';
  const rows = [...catalog.matchAll(/^\| `([a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*)`/gm)].map((m) => m[1]);
  const specs = discoverSpecFiles(path.join(root, 'openspec/specs')).map((entry) => entry.capability);
  assert.deepEqual([...rows].sort(), [...new Set(specs)].sort(), 'CAPABILITIES.md catalog rows must be 1:1 with openspec/specs');
});

test('the guide is reachable within two hops from the root entry chain', () => {
  const agents = read('AGENTS.md');
  assert.match(agents, /\[CAPABILITIES\]\(openspec\/CAPABILITIES\.md\)/, 'the root AGENTS.md entry chain must link the guide');
  for (const rel of ['openspec/AGENTS.md', 'openspec/methods/README.md']) {
    const text = read(rel);
    assert.match(text, /CAPABILITIES\.md/, `${rel} must point at the guide`);
  }
});

test('no wired file still locates the Capability Catalog in issues-to-openspec.md', () => {
  for (const rel of [
    'AGENTS.md',
    'openspec/AGENTS.md',
    'openspec/config.yaml',
    'openspec/schemas/bizsim/schema.yaml',
    'tools/openspec/new-change.mjs',
    'openspec/methods/issues-to-openspec.md',
    'openspec/methods/README.md',
  ]) {
    const text = read(rel);
    assert.doesNotMatch(
      text,
      /Capability Catalog[^\n]*issues-to-openspec|issues-to-openspec[^\n]*Capability Catalog/,
      `${rel} must point the catalog at openspec/CAPABILITIES.md, not issues-to-openspec.md`,
    );
  }
});
