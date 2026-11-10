import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/run.mjs';
import { manualFacts, requiredManualFacts } from '../../checks/release/manual-facts.mjs';

const PACK = path.join(ROOT, 'packages/bizsim-pack');
const MANUAL = path.join(ROOT, '_dist', '安装手册.md');
const manifest = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8'));
const vendor = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor/MANIFEST.json'), 'utf8'));
const text = fs.readFileSync(MANUAL, 'utf8');

test('the manual repeats every volatile fact from the one facts source', () => {
  const facts = manualFacts({ manifest, vendorTag: vendor.tag, date: '2026-01-01', tarballPath: null });
  for (const [label, value] of requiredManualFacts(facts)) {
    assert.ok(value.length > 0, `${label} is empty in the facts source`);
    assert.ok(text.includes(value), `manual does not repeat ${label} (${value})`);
  }
  assert.match(text, new RegExp(`^\\| 版本 \\| ${manifest.version.replaceAll('.', '\\.')} \\|$`, 'm'));
  assert.match(text, new RegExp(`- 端口：本手册使用 ${facts.port}；`));
  assert.match(text, new RegExp(`- 启动入口：\\\`dsh --profile ${facts.profile}\\\``));
});

test('the manual digest matches the packed tarball when that file is present', () => {
  const digest = /^\| SHA-256 \| `([0-9a-f]{64})`/m.exec(text)?.[1];
  assert.match(digest ?? '', /^[0-9a-f]{64}$/, 'the manual has no SHA-256 row; rerun pnpm export-dist');
  const tarball = path.join(ROOT, '_dist', `${manifest.name}-${manifest.version}.tgz`);
  if (!fs.existsSync(tarball)) return;
  const actual = crypto.createHash('sha256').update(fs.readFileSync(tarball)).digest('hex');
  assert.equal(digest, actual, 'the manual digest does not describe the packed tarball');
});

test('the manual template hardcodes neither the profile name nor the port', () => {
  const source = fs.readFileSync(path.join(ROOT, 'checks/release/export-dist.mjs'), 'utf8');
  assert.equal(/(?<![-\w])bizsim(?![-\w])/.test(source), false, 'export-dist still hardcodes the profile name');
  assert.equal(/\b3132\b/.test(source), false, 'export-dist still hardcodes the port');
});
