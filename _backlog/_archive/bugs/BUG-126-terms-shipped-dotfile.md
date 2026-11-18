---
status: 已修
opened: 2026-11-18
severity: P2
fix: shipped-tree-dotfiles
review: agent
reviewed: 2026-11-18
reviewer: subagent:8ce61dab-5966-405e-9d07-70df9919cd96
review_note: backlog:prove-red BUG-126 RED then GREEN (not ok 1 - a retired term in a shipped dot-directory is red); review finding on '!' entries fixed in the same change
---

# BUG-126: terms scan misses retired words in shipped dot-directories

## 症状

`terms` 的“shipped Markdown”来自 `package.json#files` 的 `fs.globSync`；一个
`presets/<hidden>/SKILL.md` 里的 “data plane” 不会被扫描，`checkTerms` 仍
`ok:true`。但 `pnpm pack` 会把这个 dot-directory 打进 tarball——一个模型可见的
skill 可以重新引入 retired term 而不红。

## 根因

[terms.mjs](../../checks/terms.mjs) 的 `packagedMarkdown` 对 glob 入口用
`fs.globSync(path.join(base, rel))` 的默认行为（不匹配 dotfile/dot-directory）；
BUG-105 的修复把“shipped tree”作为扫描源，但没有覆盖 dotfile。owner：
`checks/terms.mjs`。boundary：`LIVE_DIRS`/`LIVE_FILES`、`PACK_FILE`、
`docs/CONTEXT.md` 的 registered term 仍必须扫描；非 dot 的 shipped Markdown
行为不变。证伪：dot-directory 里的 retired term 让 gate 红，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs
# terms-shipped-dotfile -> CONFIRMED (dotfile term missed)
```

fixture：`packages/bizsim-pack/package.json` = `{"files":["presets/**"]}`，
`presets/<hidden>/SKILL.md` 含 “data plane”；`checkTerms` 返回 `ok:true`。
`pnpm pack` 会带这个文件。

## 本该红的检查

`terms` 的 shipped-Markdown walk。BUG-105 的目标是“a new shipped tree is scanned
because it ships”；dot-directory 也是 shipped tree。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-125（a shipped-tree scanner sees dot entries）
- 同组: BUG-125-pack-identity-shipped-dotfile（primary）

## 修好判据

- 永久回归: `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped dot-directory is red`
  同时保持 `presets/**`、`locale/<probe>.md`、新 shipped tree 的现有负例。

## 红绿证据

- 先红: `node --test --test-name-pattern="a retired term in a shipped dot-directory is red" tests/checks/gates/terms.test.mjs` -> `presets/.<hidden>/SKILL.md` 里的 retired term 不红（glob 跳过 dot 目录）
- 后绿: 同一命令 -> pass；两个文件 17 tests pass；`pnpm test:spec`/`test:checks` 无新增红
- 变异: `pnpm backlog:prove-red BUG-126-terms-shipped-dotfile`（反向补丁见下）

```diff
diff --git b/checks/terms.mjs a/checks/terms.mjs
index fa80bf4..dd5dcad 100644
--- b/checks/terms.mjs
+++ a/checks/terms.mjs
@@ -81,29 +81,6 @@ function walkMarkdown(root, rel, out) {
  * because it ships. A malformed manifest is the `pack` gate's finding; this walk
  * degrades to the contract set instead of throwing.
  */
-/** The files `files` ships, in order (`!` removes, later entries re-include). */
-function shippedPackFiles(base, entries) {
-  const shipped = new Set();
-  const files = walkPack(base);
-  for (const entry of entries) {
-    const pattern = String(entry).replace(/^\.\//, '');
-    const exclude = pattern.startsWith('!');
-    const bare = exclude ? pattern.slice(1) : pattern;
-    const matchers = [globToRegExp(bare)];
-    try {
-      if (fs.statSync(path.join(base, bare)).isDirectory()) matchers.push(globToRegExp(`${bare}/**`));
-    } catch {
-      // a file entry: the exact matcher is enough
-    }
-    for (const file of files) {
-      if (!matchers.some((matcher) => matcher.test(file))) continue;
-      if (exclude) shipped.delete(file);
-      else shipped.add(file);
-    }
-  }
-  return shipped;
-}
-
 function packagedMarkdown(root) {
   const out = [];
   let entries = [];
@@ -114,11 +91,30 @@ function packagedMarkdown(root) {
     return out;
   }
   const base = path.join(root, 'packages/bizsim-pack');
-  // A walk, not a glob: `pnpm pack` ships dot-named files and directories, and the
-  // ordered entries decide what actually ships (`!` removes, a later entry re-includes).
-  for (const rel of shippedPackFiles(base, entries)) {
-    if (!rel.endsWith('.md')) continue;
-    out.push(path.posix.join('packages/bizsim-pack', rel));
+  for (const entry of entries) {
+    const rel = String(entry).replace(/^\.\//, '');
+    // A manifest entry may be a tree (`presets/**`), a plain path, or a glob
+    // (`locale/*.json`). Expand the glob so a future `*.md` pattern is read too.
+    if (rel.includes('*')) {
+      let matches = [];
+      try {
+        matches = fs.globSync(path.join(base, rel));
+      } catch {
+        matches = [];
+      }
+      for (const file of matches) {
+        if (!file.endsWith('.md') || file.includes(`${path.sep}node_modules${path.sep}`)) continue;
+        if (!fs.statSync(file).isFile()) continue;
+        out.push(path.relative(root, file).split(path.sep).join('/'));
+      }
+      continue;
+    }
+    const abs = path.join(base, rel);
+    if (!fs.existsSync(abs)) continue;
+    const stat = fs.statSync(abs);
+    const full = path.posix.join('packages/bizsim-pack', rel);
+    if (stat.isDirectory()) walkMarkdown(root, full, out);
+    else if (rel.endsWith('.md')) out.push(full);
   }
   return out;
 }
@@ -154,54 +150,6 @@ export function retiredHits(text) {
   return hits;
 }
 
-/** A manifest glob as a RegExp over posix relative paths (`**` crosses directories). */
-function globToRegExp(glob) {
-  let out = '^';
-  for (let i = 0; i < glob.length; i += 1) {
-    const char = glob[i];
-    if (char === '*') {
-      if (glob[i + 1] === '*') {
-        if (glob[i + 2] === '/') {
-          out += '(?:.*/)?';
-          i += 2;
-        } else {
-          out += '.*';
-          i += 1;
-        }
-      } else {
-        out += '[^/]*';
-      }
-    } else if (char === '?') {
-      out += '[^/]';
-    } else {
-      out += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
-    }
-  }
-  return new RegExp(`${out}$`);
-}
-
-/** Regular files under `root` as posix relative paths; no node_modules, no symlinks. */
-function walkPack(root) {
-  const files = [];
-  const visit = (rel) => {
-    let entries = [];
-    try {
-      entries = fs.readdirSync(rel === '' ? root : path.join(root, rel), { withFileTypes: true });
-    } catch {
-      return;
-    }
-    for (const entry of entries) {
-      if (entry.name === 'node_modules' || entry.name === '.git') continue;
-      const child = rel === '' ? entry.name : `${rel}/${entry.name}`;
-      if (entry.isSymbolicLink()) continue;
-      if (entry.isDirectory()) visit(child);
-      else if (entry.isFile()) files.push(child);
-    }
-  };
-  visit('');
-  return files;
-}
-
 export function checkTerms(root) {
   const errors = [];
   let ledger;
```

## 修复关联

fixed by `shipped-tree-dotfiles`；落地 `checks/terms.mjs` 的 `packagedMarkdown`（同一 walk/匹配规则展开 `files` glob），回归在 `tests/checks/gates/terms.test.mjs`。
