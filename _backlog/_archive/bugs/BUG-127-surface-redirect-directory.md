---
status: 已修
opened: 2026-11-18
severity: P2
fix: redirect-successor-integrity
review: agent
reviewed: 2026-11-18
reviewer: subagent:160b2929-95a9-41f6-a713-7e7128706d75
review_note: backlog:prove-red BUG-127 RED then GREEN (not ok 1 - a directory redirect row names the current product directory); independent review PASS WITH FINDINGS (stale 先红 title, understated ledger doc, static-closure limit, equality branch untested) — all fixed; the repository's own rows stay green; verify:fast PASS
---

# BUG-127: surface redirects a directory row to any existing directory

## 症状

`docs/surface-redirects.md` 的 `| dev/ | tools/dev/ |` 改成 `| dev/ | tools/ |`
后，`checkSurface` 仍 `ok:true`。`dev/` 是 directory row；`tools/` 是一个存在的
目录，`redirectTargetErrors` 只检查 `stat.isDirectory()` 就返回空。读者按表找到
的是 `tools/` 这个宽目录，不是 `dev/` 的当前产品 `tools/dev/`。

## 根因

[surface.mjs](../../checks/gates/surface.mjs) 的 `redirectTargetErrors`：
`if (dirRow && !stat.isDirectory()) ...; if (dirRow) return [];`——目录行的目标
只验“是目录”，不验 basename/rename map/declared successor。BUG-101 的修复
把“文件行到文件”和“目录行到目录”分开了，但目录行仍可指向任意目录。owner：
`checks/gates/surface.mjs`。boundary：`dev/` 仍必须不存在；`tools/dev/` 仍必须
存在；`RETIRED_PREFIXES` 双向一致不变；文件行的 basename/script 规则不变。
证伪：`dev/`→任意目录让 gate 红，这个观察就不成立。

## 复现

一次性副本；把 `| \`dev/\` | \`tools/dev/\` |` 改成 `| \`dev/\` | \`tools/\` |`；
`node --input-type=module -e "import {checkSurface} from './checks/gates/surface.mjs'; console.log(checkSurface(process.cwd()))"`。
Observed：`{ok:true}`；Expected：红，说明目标不是 `dev/` 的当前产品。
完整探针：`runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs` 的
`surface-directory-row-wrong-dir`。

## 本该红的检查

`surface` 的 redirect ledger。目录行的“当前产品”不应该只是“任意存在的目录”。

## 修复编组

- 编组: cluster
- 共同契约: a redirect row names the retired path's current product: a directory row lands on a declared surface group, and a renamed file row names a pnpm script whose static import closure runs the target.
- 同组: BUG-128-surface-redirect-script
- 不并组: BUG-120..126 是 gate 内容与 shipped 枚举（已归档）；本组是 redirect ledger 的目标语义，owner 是 surface gate。

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a directory redirect row names the current product directory`
  同时保持 `dev/`→`tools/dev/`、`checks/audit/`→`probes/analyze/` 等目录行绿；
  文件行的 basename/script 负例仍红。

## 红绿证据

- 先红: `node --test --test-name-pattern="a directory redirect row names the current product directory" tests/checks/gates/surface.test.mjs` -> `| dev/ | tools/ |` 仍 `ok:true`（只验目标存在且是目录）
- 后绿: 同一命令 -> pass；`node --test tests/checks/gates/surface.test.mjs` 53 tests pass
- 变异: `pnpm backlog:prove-red BUG-127-surface-redirect-directory`（反向补丁见下）

```diff
diff --git b/checks/gates/surface.mjs a/checks/gates/surface.mjs
index 11200b6..7655d4c 100644
--- b/checks/gates/surface.mjs
+++ a/checks/gates/surface.mjs
@@ -269,7 +269,7 @@ function redirectPath(cell) {
   return match ? trimSlash(match[1].trim()) : null;
 }
 
-function redirectTargetErrors(root, from, cell, dirRow, groups) {
+function redirectTargetErrors(root, from, cell, dirRow) {
   const raw = String(cell ?? '');
   const match = raw.match(/`([^`]+)`/);
   const target = redirectPath(cell);
@@ -281,15 +281,7 @@ function redirectTargetErrors(root, from, cell, dirRow, groups) {
   if (dirRow && !stat.isDirectory()) {
     return [`${from}/ redirects to a file; a directory row needs a directory`];
   }
-  if (dirRow) {
-    // The row names the retired directory's current product, which the contract
-    // declares as a group: `tools/dev/` is a product, `tools/` is only a face root.
-    const targetPath = trimSlash(target);
-    if (groups !== null && !groups.some((group) => targetPath === group || targetPath.startsWith(`${group}/`))) {
-      return [`${from}/ redirects to ${target}, which is not a declared surface group; a directory row names the product`];
-    }
-    return [];
-  }
+  if (dirRow) return [];
   if (!stat.isFile()) return [`${from} redirects to a directory; a file row needs a file`];
   if (path.basename(from) === path.basename(target)) return [];
   if (!/\b(retired|replaced)\b/i.test(note)) {
@@ -304,52 +296,11 @@ function redirectTargetErrors(root, from, cell, dirRow, groups) {
     scripts = {};
   }
   if (!scripts[script]) return [`${from} names \`pnpm ${script}\`, which package.json does not define`];
-  const targetRel = path.relative(root, abs).split(path.sep).join('/');
-  if (!scriptClosure(root, script).has(targetRel)) {
-    return [`${from} names \`pnpm ${script}\`, but that script does not run ${target}`];
-  }
   return [];
 }
 
-/**
- * The files a package.json script runs, plus their static relative imports. A script
- * whose command is `node <entry>` and whose closure reaches the target really runs it;
- * a dynamic runner (`pnpm test`) does not statically reach a successor.
- */
-function scriptClosure(root, script) {
-  let scripts = {};
-  try {
-    scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts ?? {};
-  } catch {
-    scripts = {};
-  }
-  const command = String(scripts[script] ?? '');
-  const queue = command
-    .split(/&&|\|\|/)
-    .map((part) => part.trim())
-    .map((part) => /^node\s+(\S+\.m?js)/.exec(part)?.[1])
-    .filter(Boolean)
-    .map((entry) => String(entry).replace(/^\.\//, ''));
-  const seen = new Set();
-  while (queue.length > 0) {
-    const rel = path.posix.normalize(String(queue.shift()));
-    if (seen.has(rel)) continue;
-    seen.add(rel);
-    let text = '';
-    try {
-      text = fs.readFileSync(path.join(root, rel), 'utf8');
-    } catch {
-      continue;
-    }
-    for (const match of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
-      queue.push(path.posix.join(path.posix.dirname(rel), match[1]));
-    }
-  }
-  return seen;
-}
-
 /** A redirect row must point from a path that is gone to that path's current product. */
-function redirectErrors(root, rows, groups) {
+function redirectErrors(root, rows) {
   if (rows === null) return [`${REDIRECT_FILE}: no '## Redirects' table (heading, header and separator required)`];
   const errors = [];
   const olds = [];
@@ -370,7 +321,7 @@ function redirectErrors(root, rows, groups) {
     // The retired path's kind comes from the gate input, not the table's typography:
     // `dev` and `dev/` name the same retired directory.
     const dirRow = RETIRED_PREFIXES.some((prefix) => prefix.endsWith('/') && trimSlash(prefix) === from);
-    for (const error of redirectTargetErrors(root, from, cells[1], dirRow, groups)) {
+    for (const error of redirectTargetErrors(root, from, cells[1], dirRow)) {
       errors.push(`${REDIRECT_FILE}: ${error}`);
     }
   }
@@ -511,7 +462,7 @@ export function checkSurface(root) {
     ...readmeErrors(root, positioning),
     ...groupErrors(root, groups, exceptions.map((cells) => cells[0])),
     ...entryRowErrors(root, exceptions),
-    ...redirectErrors(root, redirectRows, groups === null ? null : groups.map((cells) => trimSlash(pathCell(cells[0])))),
+    ...redirectErrors(root, redirectRows),
     ...ledgerUse.errors,
   ];
   return { ok: errors.length === 0, errors, warnings: ledgerUse.warnings };
```

## 修复关联

fixed by `redirect-successor-integrity`；落地 `checks/gates/surface.mjs` 的 `redirectTargetErrors`（目录行目标必须是 `docs/surface-contract.md` 声明过的 group 或其子目录），回归在 `tests/checks/gates/surface.test.mjs`。

两张卡共享 `surface.mjs` 的同一次结构性回退（`redirectTargetErrors` 的目录组规则与 script 闭包规则在同一文件）：`prove-red` 各自只跑自己的命名测试。
