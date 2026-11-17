---
status: 已修
opened: 2026-11-17
severity: P2
fix: gate-observation-integrity
review: agent
reviewed: 2026-11-17
reviewer: subagent:bde57df3-6a3c-4daf-a4f2-65ca40d3f70e
review_note: backlog:prove-red BUG-098-docs-links-directory-only-glob RED then GREEN (its own regression, see 红绿证据); review: subagent review of the cluster, findings addressed before archive
---

# BUG-098: docs-links accepts an inline glob that matches only a directory

## 症状

[checks/gates/docs-links.mjs](../../checks/gates/docs-links.mjs) 的 `resolves` 注释说
“a glob matches at least one file”，但实现是 `fs.globSync(candidate).length > 0`，
目录也算匹配。在一次性副本里创建一个**名字以扩展名结尾的目录** `checks/probe/<one>.mjs/`
（目录，没有文件），再在 docs/probe.md 写一个 inline-code token，内容是
checks/probe/*.mjs；`checkDocsLinks` 仍返回 `{ ok: true }`。这个 glob 没有匹配到任何
文件，只匹配到那个目录。（本卡里这两个死路径故意不写反引号：它们是复现输入，不是本卡的
路径断言。）

（原卡用 ``checks/probe-dir-only/*`` 复现，但那个 token 没有扩展名，根本不在 inline
token 语法里——门禁是“没解析”而不是“把目录当匹配”。真正的假阳性要用带扩展名的 glob
才走到 `resolves`。扩展名语法本身是“路径断言”的判据，不在本卡范围。）

## 根因

`checks/gates/docs-links.mjs` 的 `resolves` 只数 `fs.globSync` 的返回长度，没有过滤
`statSync().isFile()`。`fs.globSync` 会同时返回文件和目录，所以“a glob that matches
nothing”的修复只覆盖了 0 匹配，没覆盖“只匹配目录”的同一类假阳性；一个被移走的文件目录
可以被一个同名目录冒充。owner：`checks/gates/docs-links.mjs`。boundary：非 glob 的
inline path 仍必须存在；glob 仍必须至少匹配一个文件；不带扩展名的 glob 仍不是路径断言。
证伪：glob 只匹配目录时门禁红，这个观察就不成立。

## 复现

一次性副本（`git worktree` 给出干净树，写入只发生在副本里）；token 体放在 shell
变量里，写文档时补上反引号：

```sh
git worktree add --detach /tmp/links-probe HEAD
cd /tmp/links-probe
probe='checks/probe/*.mjs'
mkdir -p checks/probe/one.mjs
printf '%s\n' "\`$probe\`" > docs/probe.md
node --input-type=module -e "import { checkDocsLinks } from './checks/gates/docs-links.mjs'; console.log(checkDocsLinks(process.cwd()))"
cd - >/dev/null && git worktree remove --force /tmp/links-probe
```

Observed: `{ ok: true }`（glob 匹配到 checks/probe/one.mjs/ 这个目录）。
Expected: 红，错误说明 glob 没有匹配到文件。
完整矩阵：`runtime/tmp/explore/tree-audit/probe-empty-inputs.mjs` 的 `N1-docs-links-dir-only-glob`，
结果在 `runtime/tmp/explore/tree-audit/r32-probes.json`；该探针的 token 无扩展名，所以
证明的是“未解析”，本卡用带扩展名的变体补齐真正的 `resolves` 假阳性。

## 本该红的检查

`docs-links` 自己；`checks/<glob>.nope`（0 匹配）已经会红，说明这是同一断言的文件类型漏判，
不是新面。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-096（a match must be a file）
- 同组: BUG-096（primary）, BUG-097, BUG-103

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.mjs` :: `an inline glob that matches only a directory is not a resolved path`
  同时保持 `checks/<glob>.nope` 红、真实 glob 绿；`docs-links` 的 archive 例外不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="an inline glob that matches only a directory is not a resolved path" tests/checks/gates/repo-gates.test.mjs` -> directory-only glob must go red / true !== false（globSync 把目录算成匹配）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-098-docs-links-directory-only-glob`（反向补丁见下）

```diff
diff --git b/checks/gates/docs-links.mjs a/checks/gates/docs-links.mjs
index f69ba3c..3298fe7 100644
--- b/checks/gates/docs-links.mjs
+++ a/checks/gates/docs-links.mjs
@@ -1,6 +1,6 @@
 import fs from 'node:fs';
 import path from 'node:path';
-import { exists, globFiles, walk } from './lib.mjs';
+import { exists, walk } from './lib.mjs';
 
 // GitHub-style heading slug; enough for relative docs links, not a full parser.
 function slug(text) {
@@ -92,14 +92,16 @@ function archivePointerErrors(root, errors) {
 
 /**
  * A token resolves when a file exists there, or a glob matches at least one
- * **file**. A glob that matches nothing is how `installation/*.test.mjs` and a
- * pre-move `checks/**` hide: the old scan skipped every token containing `*`. A
- * glob that matches only a directory is the same false positive one level down,
- * so the match must be a regular file (`globFiles`).
+ * file. A glob that matches nothing is how `installation/*.test.mjs` and a
+ * pre-move `checks/**` hide: the old scan skipped every token containing `*`.
  */
 function resolves(candidate) {
   if (!candidate.includes('*')) return exists(candidate);
-  return globFiles(candidate).length > 0;
+  try {
+    return fs.globSync(candidate).length > 0;
+  } catch {
+    return false;
+  }
 }
 
 /** Generated or local-only trees: a doc may name them even when a clone is empty. */
@@ -192,7 +194,7 @@ export function checkDocsLinks(root) {
         if (candidates.length === 0) continue;
         if (!candidates.some(resolves)) {
           errors.push(token.includes('*')
-            ? `${path.relative(root, file)} -> inline glob ${token} matches no file`
+            ? `${path.relative(root, file)} -> inline glob ${token} matches nothing`
             : `${path.relative(root, file)} -> inline path ${token} does not resolve`);
         }
       }
```

## 修复关联

fixed by `gate-observation-integrity`；落地 `checks/gates/docs-links.mjs` 的 `resolves`。同类位置：`checks/gates/surface.mjs` 的 exception glob（BUG-097）；两者共用 `checks/gates/lib.mjs` 的 `globFiles`。
