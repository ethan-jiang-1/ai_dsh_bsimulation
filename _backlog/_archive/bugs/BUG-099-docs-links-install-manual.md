---
status: 已修
opened: 2026-11-17
severity: P2
fix: gate-scope-structure
review: agent
reviewed: 2026-11-17
reviewer: subagent:175040ed-1da3-41dd-bfb3-fff525a1e9a7
review_note: "backlog:prove-red BUG-099 RED then GREEN (not ok 1 - a dead path in the tracked install manual is red); independent review of gate-scope-structure: PASS WITH FINDINGS (2 should-fix: applied-record/task wording, card repro portability; 4 notes: empty-carrier test added, terms non-member recorded, re-cut verified by inspection) — all addressed before the closeout commit; verify:fast PASS"
---

# BUG-099: docs-links does not scan the tracked install manual

## 症状

`_dist/安装手册.md` 是 `_dist/` 里唯一被跟踪的文件，也是用户拿到的安装入口；但
[checks/gates/docs-links.mjs](../../checks/gates/docs-links.mjs) 的 roots 列表没有 `_dist`
（只有 `README.md`、`docs`、`checks`、`tests`、`probes`、`tools`、`snapshots`、`_backlog`、
`openspec`、pack 路径）。在一次性副本里给手册追加一行 `` `checks/<probe>.mjs` ``，
`checkDocsLinks` 仍返回 `{ ok: true }`。搬动/清扫可以在手册里留下一个用户可见的死路径，
而 no gate 发现。

## 根因

`checkDocsLinks` 只扫描硬编码的 roots；`_dist` 被当作生成目录排除。
[checks/gates/release.mjs](../../checks/gates/release.mjs) 的 `distManualProblems` 只校验
版本、tarball 名、SHA-256、baseline，不校验手册里的路径。owner：`checks/gates/docs-links.mjs`
（或 `checks/gates/release.mjs` 加一个 manual-specific path check）。boundary：版本/摘要/
baseline 检查必须保持；手册仍是唯一可跟踪的 `_dist` 文件。证伪：手册里的死路径会让某个门禁红，
这个观察就不成立。

## 复现

一次性副本（`git worktree` 给出干净树；`_dist/安装手册.md` 在 HEAD 里是跟踪文件，
追加只发生在副本里）：

```sh
probe=$(mktemp -d)
git worktree add --detach "$probe" HEAD
cd "$probe"
printf '\n`checks/<probe>.mjs`\n' >> _dist/安装手册.md
node --input-type=module -e "import { checkDocsLinks } from './checks/gates/docs-links.mjs'; console.log(checkDocsLinks(process.cwd()))"
cd - >/dev/null && git worktree remove --force "$probe"
```

Observed: `{ ok: true }`。Expected: 红，错误命名 `_dist/安装手册.md` 里的死路径。
原始探索矩阵（一次性便利，不是复现）：`runtime/tmp/explore/tree-audit/probe-empty-inputs.mjs` 的
`N1-docs-links-dist-manual-dead-path`，结果在 `r32-probes.json`；本卡的 worktree 命令是复现。

## 本该红的检查

`docs-links`（或 manual check）。手册是 live carrier，不是 history；`_dist` 是 handoff 目录，
不是“不检查”的理由。`docs-links` 的 roots 漏了它，`release` 只查版本/摘要。

## 修复编组

- 编组: cluster
- 共同契约: a gate's scope is the class of live members, discovered by rule, not a hand-maintained list that can omit one.
- 同组: BUG-100, BUG-102
- 不并组: BUG-096/097/098/103 是"观测"族（匹配是不是文件、扫描是不是空）；BUG-101 是"身份"族（redirect 指向哪个产品）。

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.mjs` :: `a dead path in the tracked install manual is red`
  同时保持 `release` 的版本/tarball/SHA-256/baseline 检查绿；`_dist` 里出现第二个 tracked 文件仍红。

## 红绿证据

- 先红: `node --test --test-name-pattern="a dead path in the tracked install manual is red" tests/checks/gates/repo-gates.test.mjs` -> install manual must go red / true !== false（手册不在 roots 列表里，gate 返回 ok）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-099-docs-links-install-manual`（反向补丁见下）

```diff
diff --git b/checks/gates/docs-links.mjs a/checks/gates/docs-links.mjs
index 9a193b9..f69ba3c 100644
--- b/checks/gates/docs-links.mjs
+++ a/checks/gates/docs-links.mjs
@@ -135,34 +135,21 @@ function tokenCandidates(root, file, token) {
   return candidates;
 }
 
-/**
- * The live carriers this gate judges: every Markdown file except the frozen layer
- * (skipped per file below) and the trees that are tool state or a vendored copy.
- * The set is an **exclusion** list on purpose. The old inclusion list named 18
- * roots and silently omitted `_dist/安装手册.md` (the tracked install entry) and
- * `packages/bizsim-pack/CHANGELOG.md`; a new carrier there was never read
- * (BUG-099/102). Dot-directories are agent/profile state (` .agents`, `.dsh`,
- * `.pnpm-store`) and CI config, not prose.
- */
-const NON_CARRIER_ROOTS = new Set(['node_modules', 'vendor', 'runtime', 'runs']);
-
-export function carrierFiles(root) {
-  const files = [];
-  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
-    if (entry.name.startsWith('.') || NON_CARRIER_ROOTS.has(entry.name)) continue;
-    const full = path.join(root, entry.name);
-    if (entry.isDirectory()) walk(full, files);
-    else if (entry.name.endsWith('.md')) files.push(full);
-  }
-  return files;
-}
-
 export function checkDocsLinks(root) {
   const errors = [];
-  const files = carrierFiles(root);
-  // A scan that found no carrier proves nothing; fail instead of reporting clean.
-  if (files.length === 0) {
-    errors.push('docs-links: no live Markdown carrier found (an empty scan proves nothing)');
+  const roots = [
+    'README.md', 'CHARTER.md', 'AGENTS.md', 'CONTEXT-MAP.md',
+    'docs', 'checks', 'tests', 'probes', 'tools', 'snapshots',
+    '_backlog/README.md', '_backlog/triggers.md', '_backlog/methods', '_backlog/research', '_backlog/issues', '_backlog/bugs',
+    'openspec',
+    'packages/bizsim-pack/README.md', 'packages/bizsim-pack/src', 'packages/bizsim-pack/scripts', 'packages/bizsim-pack/scaffold',
+  ];
+  const files = [];
+  for (const rel of roots) {
+    const p = path.join(root, rel);
+    if (!exists(p)) continue;
+    if (fs.statSync(p).isDirectory()) walk(p, files);
+    else files.push(p);
   }
   for (const file of files) {
     if (!file.endsWith('.md')) continue;
```

## 修复关联

fixed by `gate-scope-structure`；落地 `checks/gates/docs-links.mjs`（载体改为 fail-closed 发现 + 空扫描即红）。同类位置：`packages/bizsim-pack/CHANGELOG.md`（BUG-102，同一份旧 roots 列表漏掉的载体）、`checks/gates/openspec.mjs` 的 core 集合（BUG-100，同一“清单漏项”机制）。`_dist` 的版本/tarball/SHA-256/baseline 检查不变。
