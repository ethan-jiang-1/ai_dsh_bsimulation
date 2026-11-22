import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { at } from '../../helpers/paths.mjs';
import { EN } from '../../../packages/bizsim-pack/src/client/dictionaries-en.mjs';

/**
 * The retirement fact has one owner (the live registration and its dictionary);
 * this guard derives the documented labels from that dictionary and scans the
 * tracked tree instead of a hand-written carrier list. History and the intent
 * ledger may name the retired entry; a live carrier may not.
 *
 * This is an e2e suite because it runs `git ls-files`; a spec suite may not
 * start a child process.
 */
const RETIRED = new RegExp(['新', '建推演'].join('') + '|New simulation');
const EXCLUDED = (rel) => rel.startsWith('_backlog/')
  || rel.startsWith('openspec/changes/')
  || rel.startsWith('openspec/specs/')
  || rel === 'docs/decisions.md'
  || rel === 'packages/bizsim-pack/CHANGELOG.md'
  || rel === 'tests/lib/cockpit/retired-entry-carrier.e2e.mjs'
  || rel === 'tests/contracts/cockpit-client.spec.mjs'
  || rel === 'probes/e2e/journey.mjs';

test('the retired entry has no live carrier', () => {
  const specText = fs.readFileSync(at('openspec/specs/cockpit/spec.md'), 'utf8');
  const clientReadme = fs.readFileSync(at('packages/bizsim-pack/src/client/README.md'), 'utf8');
  const design = fs.readFileSync(at('docs/design/40-cockpit.md'), 'utf8');

  // The documented labels come from the dictionary, not a second copy.
  const labels = ['tab.guide', 'cases.title', 'process.title', 'settings.title'].map((key) => EN[key]);
  const docs = [specText, clientReadme, design].join('\n');
  for (const label of labels) {
    assert.ok(docs.includes(label), `the documented tabs omit the dictionary label "${label}"`);
  }

  // A spec requirement may quote the retired entry in a negative rule; the
  // Purpose must not. This is the carrier the sweep missed.
  const purpose = specText.slice(specText.indexOf('## Purpose'), specText.indexOf('## Requirements'));
  assert.doesNotMatch(purpose, RETIRED, 'the spec Purpose names the retired entry');
  assert.ok(purpose.includes(EN['tab.guide']), 'the spec Purpose names the live guide title');

  const tracked = execFileSync('git', ['ls-files'], { cwd: at('.'), encoding: 'utf8' })
    .split('\n').filter(Boolean).filter((rel) => !EXCLUDED(rel));
  const hits = tracked.filter((rel) => {
    try {
      return RETIRED.test(fs.readFileSync(at(rel), 'utf8'));
    } catch {
      return false;
    }
  });
  assert.deepEqual(hits, [], `retired entry in live carriers: ${hits.join(', ')}`);

  const casesRow = clientReadme.split('\n').find((line) => line.includes('`surfaces/cases.mjs`'));
  assert.ok(casesRow, 'the client module table has a surfaces/cases.mjs row');
  assert.doesNotMatch(casesRow, /create form/i, 'the module table describes a create form');
});
