import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkResearchShape } from '../../checks/gates/research.mjs';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-research-shape-'));
}

function write(root, rel, text = '') {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}

function titlePage(heading, materials = []) {
  return `# ${heading}

> 问题：这轮研究要回答什么
> 消费者：—（还没有卡）
> 产出的卡：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
${materials.map((name) => `| [${name}](${name}) | 材料 | 2026-10-30 |`).join('\n')}
`;
}

function indexPage(threads) {
  return `# research

| 名头 | 问题 | 消费者 | 材料 |
|---|---|---|---|
${threads.map((thread) => `| [${thread}/](${thread}/README.md) | q | c | 1 |`).join('\n')}
`;
}

function expectError(result, pattern, label) {
  assert.equal(result.ok, false, `${label} must go red`);
  assert.match(result.errors.join('; '), pattern, label);
}

test('shelf root may only hold README.md', () => {
  const root = tempRoot();
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']));
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread'));
  write(root, '_backlog/research/loose-note.md', '# stray\n');
  expectError(checkResearchShape(root), /shelf root may only hold README\.md.*loose-note\.md/, 'flat file');
});

test('every research thread needs a title page', () => {
  const root = tempRoot();
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']));
  write(root, '_backlog/research/2026-10-30-thread/material.md', '# material\n');
  expectError(checkResearchShape(root), /2026-10-30-thread: missing title page README\.md/, 'missing title page');
});

test('a title page must carry the three header lines', () => {
  const root = tempRoot();
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']));
  write(root, '_backlog/research/2026-10-30-thread/README.md', `# thread

> 问题：这轮研究要回答什么
> 产出的卡：—
`);
  expectError(checkResearchShape(root), /missing "> 消费者："/, 'missing header line');
});

test('the shelf index must name every thread', () => {
  const root = tempRoot();
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-listed']));
  write(root, '_backlog/research/2026-10-30-listed/README.md', titlePage('listed'));
  write(root, '_backlog/research/2026-10-30-forgotten/README.md', titlePage('forgotten'));
  expectError(checkResearchShape(root), /index does not name thread 2026-10-30-forgotten/, 'index');
});

test('a title page must name every material at its root', () => {
  const root = tempRoot();
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']));
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread', ['named.md']));
  write(root, '_backlog/research/2026-10-30-thread/named.md', '# named\n');
  write(root, '_backlog/research/2026-10-30-thread/unnamed.md', '# unnamed\n');
  expectError(checkResearchShape(root), /does not name material unnamed\.md/, 'material');
});

test('the archive shelf follows the same rules', () => {
  const root = tempRoot();
  write(root, '_backlog/_archive/research/README.md', indexPage(['2026-10-30-old']));
  write(root, '_backlog/_archive/research/2026-10-30-old/README.md', titlePage('old'));
  write(root, '_backlog/_archive/research/old-note.md', '# stray\n');
  expectError(checkResearchShape(root), /_archive\/research: shelf root may only hold README\.md/, 'archive flat file');
});

test('a compliant shelf passes, and candidates/ or binary assets are not materials', () => {
  const root = tempRoot();
  for (const shelf of ['_backlog/research', '_backlog/_archive/research']) {
    write(root, `${shelf}/README.md`, indexPage(['2026-10-30-thread']));
    write(root, `${shelf}/2026-10-30-thread/README.md`, titlePage('thread', ['analysis.md']));
    write(root, `${shelf}/2026-10-30-thread/analysis.md`, '# analysis\n');
    write(root, `${shelf}/2026-10-30-thread/candidates/kept.md`, '# candidate draft\n');
    write(root, `${shelf}/2026-10-30-thread/shot.png`, 'not a material');
  }
  const result = checkResearchShape(root);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
});

test('a missing shelf is not an error', () => {
  const result = checkResearchShape(tempRoot());
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
});
