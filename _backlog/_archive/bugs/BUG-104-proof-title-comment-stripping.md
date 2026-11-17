---
status: 已修
opened: 2026-11-17
severity: P2
fix: proof-title-extraction
review: agent
reviewed: 2026-11-17
reviewer: subagent:5d59eadc-0e85-466b-a160-e5528e445694
review_note: backlog:prove-red BUG-104 RED then GREEN (not ok 1 - a glob inside a fixture does not hide the following test titles); independent review PASS WITH FINDINGS (regex-quote gap, census wording) — both fixed in 889bff0; test:checks, census, verify:fast PASS
---

# BUG-104: a glob inside a fixture hides later test titles from the proof check

## 症状

`checks/gates/openspec.mjs` 的 `testTitles` 先用 `sourceWithoutComments` 去掉注释，再抽取
`test('...')` 标题；`sourceWithoutComments` 的块注释规则 `/\*[\s\S]*?\*/` 不区分字符串与
注释。于是测试文件里任何字面量 "/*"（一张 glob，例如 installation 目录下的 *.test.mjs）
都会开启一段"注释"，一直吃到文件里下一个 "*/" 为止，中间的 `test(...)` 标题全部消失。

后果有两个方向：一个真实存在的测试被报成 "does not name an exact test title"（假红），
`docs/spec-trace.md` 的证明行被一条无关的 glob 影响（顺序敏感）。

本次实测：给 `tests/checks/gates/repo-gates.test.mjs` 加一条含 checks/probe glob 的
fixture 后，抽取到的标题从 34 个掉到 24 个，`pnpm openspec:check` 立刻报
`docs/spec-trace.md: The pack imports only public DSH packages does not name an exact test
title in tests/checks/gates/repo-gates.test.mjs: host-boundary gate catches a vendor/dsh import`
——那个测试就在文件里（`test('host-boundary gate catches a vendor/dsh import', ...)`）。

同一机制还有第二个 owner：`checks/test/lanes.mjs` 的 `stripComments` 是同一段正则，被
`testCount` 用来给 suite census 计数。同一个含 glob 字符串的套件会被少数：census 记 38，
`node --test` 实际 40；两处必须共用一份实现，否则修了证明抽取、计数仍会漂。

违反的契约：[CHARTER](../../CHARTER.md) §4 "a proof names the assertion"：证明存在性检查
必须能看见真实的测试标题；以及 §3 的同一条原则——门禁的结论要基于它真的观察到的文本。

## 根因

Trigger：被测文件里出现字面量 `/*`（通常是 glob fixture），且其后到下一个 `*/` 之间还有
`test(...)`。Mechanism：`checks/gates/openspec.mjs` 的 `sourceWithoutComments` 用两条正则
直接作用在源码文本上（块注释 `/\*[\s\S]*?\*/`、行注释 `(^|[^:])\/\/[^\n]*`），没有词法状态；
`testTitles` 只在这个被截断的文本上抽取标题，`seamProofErrors` 再把"抽不到"当成"证明不存在"。
Owner：`checks/gates/openspec.mjs` 的 `sourceWithoutComments`。

Boundary：真正的注释里的 `test('...')` 仍不能算标题；`//` 出现在 `https://` 或字符串里仍
不能被当成注释；`docs/spec-trace.md` 的现有行全部保持绿。Falsifier：让一个 fixture 里的
glob 不再隐藏后面的标题（抽取数回到 34），这个观察就不成立。

## 复现

```sh
node --input-type=module -e "
import fs from 'node:fs';
const { testTitles } = await import('./checks/gates/openspec.mjs');
const src = fs.readFileSync('tests/checks/gates/repo-gates.test.mjs', 'utf8');
console.log('titles:', testTitles(src).length);
const probe = \"const token = 'checks/probe/*.mjs';\ntest('a visible title', () => {});\n\";
console.log('with a glob fixture:', testTitles(probe));
"
```

Observed：第二个调用返回 `[]`——`/*` 开启了未闭合的块注释；在真实文件里加入同样的
fixture 会让 10 个已有标题消失，并让 `pnpm openspec:check` 对一条已存在的证明行报错。
Expected：`['a visible title']`；标题抽取只看代码，不看字符串内容。

同一原语在 census 侧（`checks/test/lanes.mjs` 的 `stripComments`/`testCount`）：

```sh
node --input-type=module -e "
import { testCount } from './checks/test/lanes.mjs';
const src = 'const t = \"checks/probe/*.mjs\";\ntest(\'a\', () => {});\ntest(\'b\', () => {});\n';
console.log(testCount(src));
"
```

Observed: `0`（glob 开了未闭合注释，两个 `test(` 都被吞）。Expected: `2`。

## 本该红的检查

`none: this is a new face`。标题抽取只要"有标题"就能过，没有一条负例覆盖"注释剥离不能吞掉
真实代码"；`docs/spec-trace.md` 的证明行在正常文件里碰巧绿。

## 修复编组

- 编组: solo
- 不并组: BUG-096/097/098/103 是门禁观测（空扫描/目录匹配）；BUG-099/100/102 是门禁范围。本卡是证明抽取的词法错误，owner 与症状都不同。

## 修好判据

- 永久回归: `tests/checks/gates/openspec-flow.test.mjs` :: `a glob inside a fixture does not hide the following test titles`
  同时保持真实注释里的 `test('...')` 不算标题、`docs/spec-trace.md` 现有行全绿；
  census 侧 `tests/checks/test/suite-discovery.test.mjs :: a glob inside a fixture is not a comment for the census`
  覆盖同一原语；`pnpm test:census` 重录后四个套件的记录值变化（+4/+1/+2/+1）包含两部分：
  此前被吞的记号重新可见，以及新测试自身与 fixture 字符串里的 `test(` 记号
  （docs/testing.md 明说后者也计数，是 drift detector，不等于运行用例数）。

## 红绿证据

- 先红: `node --test --test-name-pattern="a glob inside a fixture does not hide the following test titles" tests/checks/gates/openspec-flow.test.mjs` -> `testTitles` 只返回 `['first']`（glob 与后面一条真注释配对，吞掉中间的 test）；census 侧同形状 `testCount` 返回 0
- 后绿: 同一命令 -> pass；两处共用 `stripSourceComments` 后 `pnpm test:census` 重录 4 个套件（60→64、40→41、13→15、8→9）
- 变异: `pnpm backlog:prove-red BUG-104-proof-title-comment-stripping`（反向补丁见下）

```diff
diff --git b/checks/gates/lib.mjs a/checks/gates/lib.mjs
index 597a111..a493fa0 100644
--- b/checks/gates/lib.mjs
+++ a/checks/gates/lib.mjs
@@ -71,78 +71,6 @@ export function walk(dir, out = []) {
   return out;
 }
 
-/**
- * Strip JavaScript comments while keeping string, template, and regex literals
- * intact. A plain `/* ... *\/` regex also matches a glob inside a fixture string
- * (checks/probe/*.mjs) and then eats every following test title or case until the
- * next `*\/`, which hid real titles from the spec-trace check and undercounted the
- * suite census (BUG-104). One pass with lexical state is enough: `//` and `/*` are
- * comments only outside a literal. A quote inside a regex literal (`/[\'"]/`) must
- * not open a string either, so a `/` in expression position starts a regex;
- * division after a value does not. A block comment becomes one space so
- * `a/* x *\/b` does not join into `ab`.
- */
-export function stripSourceComments(text) {
-  const src = String(text ?? '');
-  const REGEX_PRECEDERS = new Set('(,=:[!&|?{};+-*%~^<>'.split(''));
-  const REGEX_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'case', 'do', 'else', 'yield', 'await']);
-  let out = '';
-  let i = 0;
-  let significant = '';
-  let word = '';
-  const keep = (value) => { out += value; i += value.length; };
-  while (i < src.length) {
-    const ch = src[i];
-    const next = src[i + 1];
-    if (ch === '/' && next === '/') {
-      while (i < src.length && src[i] !== '\n') i += 1;
-      continue;
-    }
-    if (ch === '/' && next === '*') {
-      i += 2;
-      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
-      i += 2;
-      out += ' ';
-      continue;
-    }
-    if (ch === '/' && (significant === '' || REGEX_PRECEDERS.has(significant) || REGEX_KEYWORDS.has(word))) {
-      keep('/');
-      let inClass = false;
-      while (i < src.length) {
-        const c = src[i];
-        if (c === '\\') { keep(src.slice(i, i + 2)); continue; }
-        if (c === '[') inClass = true;
-        else if (c === ']') inClass = false;
-        else if (c === '/' && !inClass) { keep('/'); break; }
-        else if (c === '\n') break;
-        keep(c);
-      }
-      significant = '/';
-      word = '';
-      continue;
-    }
-    if (ch === '"' || ch === "'" || ch === '`') {
-      keep(ch);
-      const quote = ch;
-      while (i < src.length) {
-        const c = src[i];
-        if (c === '\\') { keep(src.slice(i, i + 2)); continue; }
-        keep(c);
-        if (c === quote) break;
-      }
-      significant = quote;
-      word = '';
-      continue;
-    }
-    keep(ch);
-    if (!/\s/.test(ch)) {
-      if (/\w/.test(ch)) word += ch;
-      else { significant = ch; word = ''; }
-    }
-  }
-  return out;
-}
-
 /**
  * The regular files a glob matches. `fs.globSync` also returns directories, so
  * counting its length let a directory stand in for the file a row or a document
diff --git b/checks/gates/openspec.mjs a/checks/gates/openspec.mjs
index 7e2f616..4f69f35 100644
--- b/checks/gates/openspec.mjs
+++ a/checks/gates/openspec.mjs
@@ -5,7 +5,7 @@ import { auditArchive } from '../../probes/analyze/archive.mjs';
 import { archiveIndexErrors } from '../../tools/openspec/archive-index.mjs';
 import { statusAuditErrors } from './archive-status.mjs';
 import { deltaCounts } from '../../tools/openspec/delta.mjs';
-import { exists, resolveChange, stripSourceComments } from './lib.mjs';
+import { exists, resolveChange } from './lib.mjs';
 import { parseDecisionLedger } from './ledger-routing.mjs';
 import {
   acceptanceIds,
@@ -391,11 +391,16 @@ export function internalHelperSuites(text) {
   });
 }
 
+/** Strip comments so a quoted `test(...)` in a comment is not a title. */
+function sourceWithoutComments(text) {
+  return String(text).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
+}
+
 /** Extract exact `test('...')` titles from a suite source. */
 export function testTitles(text) {
   const titles = [];
   const re = /\btest\s*\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1\s*,/g;
-  for (const match of stripSourceComments(text).matchAll(re)) {
+  for (const match of sourceWithoutComments(text).matchAll(re)) {
     titles.push(match[2].replace(/\\(['"`\\])/g, '$1'));
   }
   return titles;
diff --git b/checks/test/lanes.mjs a/checks/test/lanes.mjs
index 788a05a..98a9d95 100644
--- b/checks/test/lanes.mjs
+++ a/checks/test/lanes.mjs
@@ -1,6 +1,5 @@
 import fs from 'node:fs';
 import path from 'node:path';
-import { stripSourceComments } from '../gates/lib.mjs';
 
 /**
  * The test lane grammar: one file belongs to exactly one lane, and the suffix
@@ -69,7 +68,9 @@ export function spawnsProcess(text) {
 
 /** Strip comments so a predicate quoted in a comment cannot fail or pass a file. */
 export function stripComments(text) {
-  return stripSourceComments(text);
+  return String(text)
+    .replace(/\/\*[\s\S]*?\*\//g, '')
+    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
 }
 
 function laneById(id) {
```

## 修复关联

fixed by `proof-title-extraction`；落地 `checks/gates/lib.mjs` 的 `stripSourceComments`（带字符串/模板状态的一遍扫描），`checks/gates/openspec.mjs` 的 `testTitles` 与 `checks/test/lanes.mjs` 的 `stripComments`/`testCount` 共用它。

同类位置：两个 owner 是同一原语的两份拷贝，这次收成一份；census 的 7 处被吞计数是同一机制的第二个症状。未纳入：模板字面量 `$Ellipsis` 内的注释（按字符串处理，见 design 的 Non-Goals）；正则字面量不需要状态（未转义的 `//`、`/*` 不能出现在正则里）。
