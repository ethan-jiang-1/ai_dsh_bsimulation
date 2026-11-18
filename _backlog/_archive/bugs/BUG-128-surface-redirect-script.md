---
status: 已修
opened: 2026-11-18
severity: P2
fix: redirect-successor-integrity
review: agent
reviewed: 2026-11-18
reviewer: subagent:160b2929-95a9-41f6-a713-7e7128706d75
review_note: backlog:prove-red BUG-128 RED then GREEN (not ok 1 - a renamed redirect row names the successor command, not any pnpm script); shared surface.mjs patch with BUG-127, each card's test is its own
---

# BUG-128: surface redirects a renamed file to any existing pnpm script

## 症状

把一条 file row 改成不同 basename，并在 target cell 里写
`retired; use \`pnpm test\``：

```md
| `checks/release/<market-index>.mjs` | `tools/release/export-dist.mjs` retired; use `pnpm test` |
```

`checkSurface` 仍 `ok:true`。`tools/release/export-dist.mjs` 不是旧
`market-index.mjs` 的产品；`pnpm test` 只是 `package.json` 里存在的一个脚本。
BUG-101 的修复只验证“script 名存在”，没有验证 script 真的运行 successor。

## 根因

[surface.mjs](../../checks/gates/surface.mjs) 的 `redirectTargetErrors`：
basename 不同时要求 `retired|replaced` + 一个 `pnpm <script>`，然后只检查
`package.json.scripts[script]` 存在。任何已定义脚本（`test`、`verify`、`dev:gui`）
都能满足。owner：`checks/gates/surface.mjs`。boundary：不同 basename 仍必须
声明 retired/replaced；target 仍必须存在；同一 basename 的现有行不变。
证伪：`pnpm test` 作为 successor 让 gate 红，这个观察就不成立。

## 复现

一次性副本；把 `checks/release/<market-index>.mjs` 行替换成上面的两列表格行；
`checkSurface`。Observed：`{ok:true}`；Expected：红，说明 named script 不是该
retired entry 的当前命令。完整探针：`probe-fix-boundaries.mjs` 的
`surface-file-row-wrong-script`。

## 本该红的检查

`surface` 的 redirect ledger。BUG-101 的 contract 是“names the product”；一个
任意存在的 script 不是 product。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-127（a redirect row names the current product, not any existing path）
- 同组: BUG-127-surface-redirect-directory（primary）

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a renamed redirect row names the successor command, not any pnpm script`
  同时保持“无 note 红”“无 script 红”“script 不存在红”和正确 successor 绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="a renamed redirect row names the successor command, not any pnpm script" tests/checks/gates/surface.test.mjs` -> 改名行写 `retired; use pnpm test` 仍 `ok:true`（只验 script 名存在）
- 后绿: 同一命令 -> pass；`node --test tests/checks/gates/surface.test.mjs` 53 tests pass
- 变异: `pnpm backlog:prove-red BUG-128-surface-redirect-script`（反向补丁见下）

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

fixed by `redirect-successor-integrity`；落地 `checks/gates/surface.mjs` 的 `scriptClosure`（script 的 `node <entry>` + 静态相对 import 闭包必须包含 target），回归在 `tests/checks/gates/surface.test.mjs`。

两张卡共享 `surface.mjs` 的同一次结构性回退（`redirectTargetErrors` 的目录组规则与 script 闭包规则在同一文件）：`prove-red` 各自只跑自己的命名测试。
