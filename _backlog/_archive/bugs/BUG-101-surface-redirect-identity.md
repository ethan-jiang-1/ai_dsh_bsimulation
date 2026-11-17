---
status: 已修
opened: 2026-11-17
severity: P2
fix: redirect-identity
review: agent
reviewed: 2026-11-17
reviewer: subagent:65209e3f-abef-4174-a9ce-d27b076cd800
review_note: backlog:prove-red BUG-101 RED then GREEN (not ok 1 - a redirect row must point at the retired entry's current product, not any existing file); independent review PASS WITH FINDINGS (1 medium: ledger prose vs the directory-row exemption; 3 low: prose-only cell message, dir-row kind source, evidence ordering) — all addressed in 6752062 before archive
---

# BUG-101: surface redirects are existence-only and can point at the wrong product

## 症状

[checks/gates/surface.mjs](../../checks/gates/surface.mjs) 的 `redirectErrors` 只检查两件事：
旧路径不存在、新路径存在。在一次性副本里把
`| \`dev/\` | \`tools/dev/\` |` 改成 `| \`dev/\` | \`tools/README.md\` |`，
`checkSurface` 仍返回 `{ ok: true }`——一个存在但完全错误的文件也算“where it went”。

live 表里还有一条更具体的例子：`tools/openspec/<status-audit>.mjs` → `checks/gates/archive-status.mjs`。
旧文件是有 shebang + `main()` 的 CLI；新文件头部明说
“it has no CLI of its own”（[archive-status.mjs](../../checks/gates/archive-status.mjs)）。读者按 redirect
表打开新路径，得到的是一个不能运行的模块，而不是旧 entry 的当前入口。

## 根因

`redirectErrors` 没有内容/rename-map 身份检查，只 `exists(to)`；`ledger` 的语义是
“where a retired path went”（[docs/surface-redirects.md](../../docs/surface-redirects.md)），
但门禁只实现了“a path that exists”。owner：`checks/gates/surface.mjs` +
`docs/surface-redirects.md`。boundary：旧路径仍必须不存在；新路径仍必须存在；目录行仍覆盖其子路径；
`RETIRED_PREFIXES` 与表的双向一致不变。证伪：redirect 指向存在但错误的产品时门禁红，这个观察就不成立。

## 复现

一次性副本（`git worktree` 给出干净树；改动只发生在副本里）：把副本
`docs/surface-redirects.md` 里的 `| `dev/` | `tools/dev/` |` 改成
`| `dev/` | `tools/README.md` |`，然后：

```sh
probe=$(mktemp -d)
git worktree add --detach "$probe" HEAD
cd "$probe"
# 改 docs/surface-redirects.md 的 dev/ 行（见上）
node --input-type=module -e "import { checkSurface } from './checks/gates/surface.mjs'; console.log(checkSurface(process.cwd()))"
cd - >/dev/null && git worktree remove --force "$probe"
```

Observed: `{ ok: true }`。Expected: 红——目录行必须指向目录，文件行必须同名，改名必须显式声明
replacement 并给出存在的 `pnpm <script>`。

Live 证据：

```sh
git show 44eece7^:tools/openspec/status-audit.mjs | head -25
sed -n '1,14p' checks/gates/archive-status.mjs
```

## 本该红的检查

`surface` 的 redirect ledger。存在性检查已由 `redirect-target-missing` 覆盖；缺的是
“目标是不是那个 entry 的当前产品”。这不是新面，是同一行断言的语义维度。

## 修复编组

- 编组: solo
- 不并组: BUG-096/097/098/103 是"观测"族；BUG-099/100/102 是"范围"族。本卡判的是"目标是不是那个产品"，改写 `surface-redirects.md` 的语义，前后两者都不需要它。

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a redirect row must point at the retired entry's current product, not any existing file`
  同时保持 `dev still exists`、`tools/nope`、双向 prefix 一致这三条负例。
  `tools/openspec/<status-audit>.mjs` 行要么指向一个可运行的替代入口，要么显式写
  “retired; run `pnpm openspec:check`”，不能只给一个 no-CLI 模块。

## 红绿证据

- 先红: `node --test --test-name-pattern="a redirect row must point at the retired entry's current product, not any existing file" tests/checks/gates/surface.test.mjs` -> expected false, actual true（存在即通过：目录行指向文件、文件行指向别的文件名都绿）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-101-surface-redirect-identity`（反向补丁见下）

```diff
diff --git b/checks/gates/surface.mjs a/checks/gates/surface.mjs
index c0e12b7..68b8d1f 100644
--- b/checks/gates/surface.mjs
+++ a/checks/gates/surface.mjs
@@ -256,74 +256,21 @@ function groupErrors(root, rows, exceptionPaths) {
   return errors;
 }
 
-/**
- * A redirect row names the retired path's **current product**, not any path that
- * happens to exist: a directory row needs a directory, a file row needs a file with
- * the retired name, and a row that changes the name must declare a replacement and
- * name the command that does the work now. Existence alone let `dev/` point at
- * `tools/README.md` and the status-audit row at a module with no CLI (BUG-101).
- */
-/** The current path a redirect cell names: its first backticked token, or null. */
-function redirectPath(cell) {
-  const match = String(cell ?? '').match(/`([^`]+)`/);
-  return match ? trimSlash(match[1].trim()) : null;
-}
-
-function redirectTargetErrors(root, from, cell, dirRow) {
-  const raw = String(cell ?? '');
-  const match = raw.match(/`([^`]+)`/);
-  const target = redirectPath(cell);
-  const note = match ? raw.replace(match[0], '') : '';
-  if (!target) return [];
-  const abs = path.join(root, target);
-  if (!exists(abs)) return []; // the existence check reports its own error
-  const stat = fs.statSync(abs);
-  if (dirRow && !stat.isDirectory()) {
-    return [`${from}/ redirects to a file; a directory row needs a directory`];
-  }
-  if (dirRow) return [];
-  if (!stat.isFile()) return [`${from} redirects to a directory; a file row needs a file`];
-  if (path.basename(from) === path.basename(target)) return [];
-  if (!/\b(retired|replaced)\b/i.test(note)) {
-    return [`${from} redirects to ${target}, which does not keep its name; declare it retired/replaced and name the successor command`];
-  }
-  const script = note.match(/`pnpm\s+([A-Za-z0-9:_-]+)`/)?.[1] ?? null;
-  if (!script) return [`${from} declares a replacement but names no \`pnpm <script>\``];
-  let scripts = {};
-  try {
-    scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts ?? {};
-  } catch {
-    scripts = {};
-  }
-  if (!scripts[script]) return [`${from} names \`pnpm ${script}\`, which package.json does not define`];
-  return [];
-}
-
-/** A redirect row must point from a path that is gone to that path's current product. */
+/** A redirect row must point from a path that is gone to a path that is here. */
 function redirectErrors(root, rows) {
   if (rows === null) return [`${REDIRECT_FILE}: no '## Redirects' table (heading, header and separator required)`];
   const errors = [];
   const olds = [];
   for (const cells of rows) {
     const from = pathCell(cells[0]);
-    if (!from || !pathCell(cells[1])) {
+    const to = pathCell(cells[1]);
+    if (!from || !to) {
       errors.push(`${REDIRECT_FILE}: a redirect row has an empty column`);
       continue;
     }
     olds.push(from);
     if (exists(path.join(root, from))) errors.push(`${REDIRECT_FILE}: ${from} still exists; it is not retired`);
-    const to = redirectPath(cells[1]);
-    if (!to) {
-      errors.push(`${REDIRECT_FILE}: ${from}'s current path is not a backticked path`);
-      continue;
-    }
     if (!exists(path.join(root, to))) errors.push(`${REDIRECT_FILE}: ${from} redirects to ${to}, which does not exist`);
-    // The retired path's kind comes from the gate input, not the table's typography:
-    // `dev` and `dev/` name the same retired directory.
-    const dirRow = RETIRED_PREFIXES.some((prefix) => prefix.endsWith('/') && trimSlash(prefix) === from);
-    for (const error of redirectTargetErrors(root, from, cells[1], dirRow)) {
-      errors.push(`${REDIRECT_FILE}: ${error}`);
-    }
   }
   const rowSet = new Set(olds);
   const gateSet = new Set(RETIRED_PREFIXES.map(trimSlash));
```

## 修复关联

fixed by `redirect-identity`；落地 `checks/gates/surface.mjs`（`redirectTargetErrors`：目录行→目录、文件行→同名文件、改名必须声明 retired/replaced 并给出存在的 `pnpm <script>`）与 `docs/surface-redirects.md`（规则与 status-audit 行）。

同类位置：`docs/surface-redirects.md` 的 6 条 `checks/release/<file>.mjs` → `tools/release/<file>.mjs` 仍靠同名成立；目录行 `checks/audit/` → `probes/analyze/` 是改名但只做类型判断（ledger 的语义是"打开哪个产品"，目录换名不改变入口）。已知限制：同名但不同目录的错目标仍会通过（类型+名字+存在，不是内容同一），由评审确认搬动；这条限制写进了 ledger 的 "How this stays true"。独立评审 PASS WITH FINDINGS：目录行改名在 prose 里补明、无 backtick 的路径单元改报 `is not a backticked path`、目录行 kind 改由 `RETIRED_PREFIXES` 决定——都在落地提交里修掉。
