import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLOW, checkDocumentOnly, scannedFiles, violationsIn } from '../../../checks/gates/document-only.mjs';
import { ROOT } from '../../helpers/run.mjs';

test('a table-row scan in any src/lib module is named, including Probe P4 pipe regexes', () => {
  const source = "export function checkX(text) {\n  if (!text.split('\\n').some((l) => l.trim().startsWith('|'))) return;\n}\n";
  assert.match(violationsIn(source, 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /table-row scan/);
  assert.match(violationsIn("const cells = line.split('|');\n", 'packages/bizsim-pack/src/lib/decisions.mjs').join('; '), /table-row scan/);
  assert.match(violationsIn('const cells = line.split(/\\|/);\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /table-row scan/);
  assert.match(violationsIn('if (/^\\|/.test(line)) {}\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /table-row scan/);
  assert.match(violationsIn('const ok = /^\\|\\s*DEC-\\d+\\s*\\|/.test(text);\n', 'packages/bizsim-pack/src/lib/gates/final.mjs').join('; '), /table-row scan/);
  const p4FinalRegex = "const row = new RegExp(`^\\\\|\\\\s*${escape(id)}\\\\s*\\\\|`, 'm');\n";
  assert.match(violationsIn(p4FinalRegex, 'packages/bizsim-pack/src/lib/gates/final.mjs').join('; '), /table-row scan/);
});

test('a heading or fence scan in any src/lib module is named', () => {
  assert.match(violationsIn('const H = /^##\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/);
  assert.match(violationsIn('const H = /^#{1,6}\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/gates/panel.mjs').join('; '), /heading scan/);
  assert.match(violationsIn('const H = /^###\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/);
  assert.match(violationsIn('const H = /^#+\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/);
  assert.match(violationsIn('if (line.startsWith("## ")) {}\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/);
  assert.match(violationsIn("const H = new RegExp('^##\\\\s');\n", 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/);
  assert.match(violationsIn('if (line.startsWith("```")) {}\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /fence scan/);
});

test('a key-line, digest, or verdict regex, or uncontained raw case write in src/lib is named', () => {
  assert.match(violationsIn('const m = /^\\s*-\\s*([^:]+):\\s*(.*)$/.exec(line);\n', 'packages/bizsim-pack/src/lib/gates/panel.mjs').join('; '), /key-line scan/);
  assert.match(violationsIn('const d = body.match(/^- brief_digest:\\s*([a-f0-9]{64})\\s*$/m);\n', 'packages/bizsim-pack/src/lib/brief-render.mjs').join('; '), /key-line scan/);
  assert.match(violationsIn('const v = text.match(/validation_verdict:\\s*(\\S+)/i);\n', 'packages/bizsim-pack/src/lib/decisions.mjs').join('; '), /verdict regex/);
  assert.match(violationsIn("fs.writeFileSync(file, 'x', 'utf8');\n", 'packages/bizsim-pack/src/lib/trace.mjs').join('; '), /raw file write/);
  assert.match(violationsIn("fs.appendFileSync(file, 'x', 'utf8');\n", 'packages/bizsim-pack/src/lib/ledger.mjs').join('; '), /raw file write/);
});

test('a structural has() needle is named', () => {
  assert.match(violationsIn("has(text, '## Core conclusion')", 'packages/bizsim-pack/src/lib/gates/x.mjs').join('; '), /structural has\(\)/);
});

test('bare key-line, fence, heading, table and raw-write variants are named', () => {
  const lib = (file) => `packages/bizsim-pack/src/lib/${file}`;
  const cases = [
    ['/^- brief_digest:/.test(l)', 'key-line scan'],
    ['/^-\\s+status:/.test(l)', 'key-line scan'],
    ['/^\\s*[-*]\\s+(\\w+):/.exec(l)', 'key-line scan'],
    ['/^```/.test(l)', 'fence scan'],
    ['/^~~~/.test(l)', 'fence scan'],
    ['/^\\s*```/.test(l)', 'fence scan'],
    ['/^(#{1,6})\\s/.exec(l)', 'heading scan'],
    ['/^ {0,3}#{1,6} /.test(l)', 'heading scan'],
    ["l.startsWith('#')", 'heading scan'],
    ['/^\\s*\\|/.test(l)', 'table-row scan'],
    ["l[0]==='|'", 'table-row scan'],
    ["l.charAt(0)==='|'", 'table-row scan'],
    ["fs.promises.writeFile(f, 'x')", 'raw file write'],
    ["fsp.writeFile(f, 'x')", 'raw file write'],
    ["import {writeFileSync} from 'node:fs';", 'raw file write'],
    ['fs.createWriteStream(f)', 'raw file write'],
    ['fs.renameSync(a, b)', 'raw file write'],
  ];
  for (const [source, id] of cases) {
    assert.match(violationsIn(source, lib('gates/x.mjs')).join('; '), new RegExp(id), source);
  }
});

test('iterating a section body for content is allowed', () => {
  const source = "export function checkX(text) {\n  for (const line of text.split('\\n')) {\n    if (line.startsWith('- ')) continue;\n  }\n}\n";
  assert.deepEqual(violationsIn(source, 'packages/bizsim-pack/src/lib/gates/x.mjs'), []);
});

test('document-only scans all of src/lib with an empty allowlist', () => {
  assert.deepEqual(ALLOW, {});
  const files = scannedFiles(ROOT);
  assert.ok(files.some((rel) => rel.endsWith('/decisions.mjs')), 'must scan non-gate src/lib modules');
  assert.ok(files.some((rel) => rel.endsWith('/gates/panel.mjs')), 'must scan gate modules');
  assert.deepEqual(checkDocumentOnly(ROOT).errors, []);
});

test('a bare case read in a gate or cockpit reader is a raw case read', () => {
  assert.match(
    violationsIn('fs.readFileSync(file);\n', 'packages/bizsim-pack/src/lib/gates/final.mjs').join('; '),
    /raw case read/,
  );
  assert.match(
    violationsIn('fs.readdirSync(dir);\n', 'packages/bizsim-pack/src/cockpit/process.mjs').join('; '),
    /raw case read/,
  );
  assert.deepEqual(
    violationsIn('fs.readFileSync(file);\n', 'packages/bizsim-pack/src/lib/ledger.mjs'),
    [],
    'a helper outside the hot surface is not claimed by this rule',
  );
  assert.deepEqual(
    violationsIn('const files = caseFiles(runDir);\nfiles.read(file);\n', 'packages/bizsim-pack/src/lib/gates/final.mjs'),
    [],
    'the contained reader is the allowed channel',
  );
});
