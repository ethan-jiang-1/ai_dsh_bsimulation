import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MAX_BP_BYTES, createCase, resolveCaseRoot } from '../../../packages/bizsim-pack/src/cockpit/new-case.mjs';

const BP = '# BP\n\nA test business plan.\n';

function hashes(dir) {
  const out = {};
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else out[path.relative(dir, full)] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
    }
  };
  walk(dir);
  return out;
}

function withRoot(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-case-'));
  const previous = {
    BSIM_CASES: process.env.BSIM_CASES,
    BSIM_HOME: process.env.BSIM_HOME,
    DSH_HOME: process.env.DSH_HOME,
  };
  process.env.BSIM_CASES = root;
  delete process.env.BSIM_HOME;
  delete process.env.DSH_HOME;
  try {
    return fn(root);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('createCase initializes one case under the configured root', () => withRoot((root) => {
  const result = createCase({ question: 'Should we enter DACH?', slug: 'alpha', bpText: BP });
  assert.equal(result.casePath, path.join(root, 'case-alpha'));
  assert.equal(path.basename(result.casePath), 'case-alpha');
  assert.ok(fs.existsSync(path.join(result.casePath, 'state.json')));
  assert.ok(fs.existsSync(path.join(result.casePath, 'RUN_RECORD.md')));
  assert.ok(fs.existsSync(path.join(result.casePath, 'input/BP.md')));
  const state = JSON.parse(fs.readFileSync(path.join(result.casePath, 'state.json'), 'utf8'));
  assert.equal(state.phase, 'intake');
  assert.equal(state.run_type, 'decision_review');
}));

test('createCase refuses a taken slug and does not touch the existing case', () => withRoot(() => {
  const first = createCase({ question: 'Q1?', slug: 'beta', bpText: BP });
  const before = hashes(first.casePath);
  assert.throws(() => createCase({ question: 'Q2?', slug: 'beta', bpText: BP }), /already exists/);
  assert.deepEqual(hashes(first.casePath), before);
}));

test('createCase refuses a missing root, bad slug, and oversized BP', () => withRoot((root) => {
  const previous = { BSIM_CASES: process.env.BSIM_CASES, BSIM_HOME: process.env.BSIM_HOME, DSH_HOME: process.env.DSH_HOME };
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-empty-home-'));
  delete process.env.BSIM_CASES;
  process.env.BSIM_HOME = emptyHome;
  try {
    assert.equal(resolveCaseRoot(), null);
    assert.throws(() => createCase({ question: 'Q?', slug: 'gamma', bpText: BP }), /no case root/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(emptyHome, { recursive: true, force: true });
  }
  assert.throws(() => createCase({ question: 'Q?', slug: 'Bad Slug', bpText: BP }), /slug/);
  assert.throws(() => createCase({ question: 'Q?', slug: 'delta', bpText: '' }), /BP text/);
  assert.throws(() => createCase({ question: 'Q?', slug: 'delta', bpText: 'x'.repeat(MAX_BP_BYTES + 1) }), /larger/);
}));

