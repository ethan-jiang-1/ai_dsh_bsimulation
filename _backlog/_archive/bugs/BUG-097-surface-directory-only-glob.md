---
status: 已修
opened: 2026-11-17
severity: P2
fix: gate-observation-integrity
review: agent
reviewed: 2026-11-17
reviewer: subagent:bde57df3-6a3c-4daf-a4f2-65ca40d3f70e
review_note: backlog:prove-red BUG-097-surface-directory-only-glob RED then GREEN (its own regression, see 红绿证据); review: subagent review of the cluster, findings addressed before archive
---

# BUG-097: surface exception rows accept a glob that matches only a directory

## 症状

[docs/surface-contract.md](../../docs/surface-contract.md) 的 Exceptions 规则说
“a glob row matches at least one file”；[surface.mjs](../../checks/gates/surface.mjs) 的
`entryRowErrors` 注释也这么说。但在一次性副本的 `## Exceptions` 表里加入
`| \`checks/gate*\` | not a surface | a glob that only matches a directory |` 后，
`checkSurface` 仍返回 `{ ok: true }`。`fs.globSync` 匹配到 `checks/gates` 目录，门禁把它当成
“至少一个匹配”。

## 根因

`checks/gates/surface.mjs` 的 `entryRowErrors` 只数 `fs.globSync(abs).length`，没有过滤
`statSync().isFile()`；目录也算匹配。这样一行“glob exception”可以只靠一个目录成立，
把真正的 entry 隐藏在“已经覆盖”的假象下。owner：`checks/gates/surface.mjs`。
boundary：file row 仍必须是一个 shebang entry；glob row 仍必须至少匹配一个**文件**。
证伪：glob 只匹配目录时门禁红，这个观察就不成立。

## 复现

一次性副本（`git worktree` 给出干净树；`mv`/编辑只发生在副本里）；在副本的
`docs/surface-contract.md` 的 `## Exceptions` 表里追加上面那行，然后：

```sh
git worktree add --detach /tmp/surface-probe HEAD
cd /tmp/surface-probe
node --input-type=module -e "import { checkSurface } from './checks/gates/surface.mjs'; console.log(checkSurface(process.cwd()))"
cd - >/dev/null && git worktree remove --force /tmp/surface-probe
```

Observed: `{ ok: true }`（glob 匹配 `checks/gates` 目录）。Expected: 红，错误说明 glob 没有匹配到文件。
完整矩阵：`runtime/tmp/explore/tree-audit/probe-empty-inputs.mjs` 的 `N1-surface-dir-only-glob`，
结果在 `runtime/tmp/explore/tree-audit/r32-probes.json`。

## 本该红的检查

`surface` 自己；“a glob row matches at least one file” 就是红判据。同类的空输入/无匹配断言
已经在同一门禁里存在（`tools/<glob>.nope` 会红），所以不是新面，是漏了“目录不算文件”。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-096（a match must be a file）
- 同组: BUG-096（primary）, BUG-098, BUG-103

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `an exception glob that matches only a directory is red`
  同时保持 `tools/<glob>.nope`（0 匹配）和 `checks/test/*`（真文件）一红一绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="an exception glob that matches only a directory is red" tests/checks/gates/surface.test.mjs` -> directory-only glob row must go red / true !== false（目录被当成 "至少一个文件"）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-097-surface-directory-only-glob`（反向补丁见下）

```diff
diff --git b/checks/gates/surface.mjs a/checks/gates/surface.mjs
index 68b8d1f..cdcda84 100644
--- b/checks/gates/surface.mjs
+++ a/checks/gates/surface.mjs
@@ -15,7 +15,7 @@
  */
 import fs from 'node:fs';
 import path from 'node:path';
-import { exists, globFiles, walk } from './lib.mjs';
+import { exists, walk } from './lib.mjs';
 import { splitLedgerRow } from './ledger-routing.mjs';
 
 export const ROOT_FACES = { checks: 'judge', probes: 'show', tools: 'operate' };
@@ -189,11 +189,9 @@ export function isEntry(file) {
 /**
  * The exception table lists entries, not a copy of the tree. A file row must
  * name an existing entry (a shebang file); a glob row must match at least one
- * **file** — a directory is not a match, or a row could cover a group by naming
- * its directory while the entry it claims to explain is gone. A library, helper,
- * config or data file needs no row: its group already says what it is. Without
- * this, the table drifts into a parallel tree of supporting files and the one
- * real exception gets lost in it.
+ * file. A library, helper, config or data file needs no row: its group already
+ * says what it is. Without this, the table drifts into a parallel tree of
+ * supporting files and the one real exception gets lost in it.
  */
 function entryRowErrors(root, rows) {
   const errors = [];
@@ -205,7 +203,9 @@ function entryRowErrors(root, rows) {
     }
     const abs = path.join(root, target);
     if (target.includes('*')) {
-      if (globFiles(abs).length === 0) errors.push(`${CONTRACT_FILE}: exception row ${target} matches no file`);
+      let matches = 0;
+      try { matches = fs.globSync(abs).length; } catch { matches = 0; }
+      if (matches === 0) errors.push(`${CONTRACT_FILE}: exception row ${target} matches nothing`);
       continue;
     }
     if (!exists(abs)) {
```

## 修复关联

fixed by `gate-observation-integrity`；落地 `checks/gates/surface.mjs`（glob 行改用 `globFiles`）。同类位置：`checks/gates/docs-links.mjs` 的 `resolves`（BUG-098）。
