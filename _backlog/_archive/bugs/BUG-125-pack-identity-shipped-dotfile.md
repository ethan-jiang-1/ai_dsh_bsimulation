---
status: 已修
opened: 2026-11-18
severity: P2
fix: shipped-tree-dotfiles
review: agent
reviewed: 2026-11-18
reviewer: subagent:8ce61dab-5966-405e-9d07-70df9919cd96
review_note: backlog:prove-red BUG-125 RED then GREEN (not ok 1 - the identity covers shipped dotfiles); independent review PASS WITH FINDINGS (dots in uncommitted card evidence, terms ignoring '!' entries) — both fixed, terms is order-aware with an exclusion regression; source and installed digests equal on all three; verify:fast PASS
---

# BUG-125: pack identity digest omits shipped dotfiles

## 症状

`pnpm pack --dry-run` 会把 `src/<probe>.mjs` 打进 tarball（162 files，
dotfile shipped true）；但 `packIdentity()` 在加入这个文件前后返回**同一个**
`digest` / `behaviorDigest` / `assetsDigest`。一个随包发布、能被 host 读到的
dotfile 可以改变，而 case 记录的 pack identity 不动。

## 根因

[pack-id.mjs](../../packages/bizsim-pack/src/lib/pack-id.mjs) 的
`shippedFiles` 用 `fs.globSync(pattern)` 的默认行为（不匹配 dotfile）；
`collect` 本身不排除 dotfile，但 `kept = files.filter(shipped.has)` 把它滤掉了。
`package.json#files` 是 `src/**` 等 glob，`pnpm pack` 会带 dotfile，两个集合不一致。
owner：`packages/bizsim-pack/src/lib/pack-id.mjs`。boundary：`package.json` 的
canonical JSON、`files` 的 `!`/re-include 语义、README/CHANGELOG 排除不变；
shipped dotfile 必须进入 digest。证伪：dotfile 改变让 digest 变，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs
# pack-identity-shipped-dotfile -> CONFIRMED; dotShipped true, digestMoved false
```

或复制包，新增 `src/<probe>.mjs`，`packIdentity` 前后比较；再用
`pnpm pack --dry-run --json` 确认它在 `files` 里。Observed：digest 相同。
Expected：shipped dotfile 改变，digest 必须变。

## 本该红的检查

`pack-id` 的 `shippedFiles`/`digestOf`。BUG-118 的 review 把 dotfile 记为
“documented limit”；但 identity 的注释说它描述“the complete installed surface”，
这个 limit 与该承诺冲突。

## 修复编组

- 编组: cluster
- 共同契约: a scanner of the shipped tree must see exactly what `pnpm pack` ships, including dot-named files and dot-directories.
- 同组: BUG-126-terms-shipped-dotfile
- 不并组: BUG-120..124 是 gate 的内容谓词（已归档）；本组是"shipped tree"的枚举边界，owner 是 pack-id 与 terms。

## 修好判据

- 永久回归: `tests/lib/case/pack-id.spec.mjs` :: `the identity covers shipped dotfiles`
  同时保持 `src/client/*.mjs` 被 `!src/client/**` 排除、`client.js` 被 re-include、
  README/CHANGELOG 不移动 digest。

## 红绿证据

- 先红: `node --test --test-name-pattern="the identity covers shipped dotfiles" tests/lib/case/pack-id.spec.mjs` -> 加入 `src/.<probe>.mjs` 前后 `digest`/`behaviorDigest` 不变（walk/glob 跳过 dot 条目）
- 后绿: 同一命令 -> pass；两个文件 17 tests pass；`pnpm test:spec`/`test:checks` 无新增红
- 变异: `pnpm backlog:prove-red BUG-125-pack-identity-shipped-dotfile`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/pack-id.mjs a/packages/bizsim-pack/src/lib/pack-id.mjs
index 81a97dc..3f13c0b 100644
--- b/packages/bizsim-pack/src/lib/pack-id.mjs
+++ a/packages/bizsim-pack/src/lib/pack-id.mjs
@@ -46,69 +46,27 @@ function collect(root, rel, out) {
  * describes the installed surface, so a file the pack does not carry must not
  * move a digest (BUG-118).
  */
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
-/**
- * The files the artifact ships, from `package.json#files` in order (`!` entries remove,
- * later entries re-include), plus the manifest. A walk, not a glob: `pnpm pack` ships
- * dot-named entries and the identity must describe the installed surface (BUG-118,
- * BUG-125).
- */
 function shippedFiles(root, manifest) {
   const shipped = new Set(['package.json']);
-  const files = walkPack(root);
   for (const entry of Array.isArray(manifest.files) ? manifest.files : []) {
     const pattern = String(entry);
     const exclude = pattern.startsWith('!');
-    const matcher = globToRegExp(exclude ? pattern.slice(1) : pattern);
-    for (const rel of files) {
-      if (!matcher.test(rel)) continue;
+    const glob = exclude ? pattern.slice(1) : pattern;
+    let matches = [];
+    try {
+      matches = fs.globSync(path.join(root, glob));
+    } catch {
+      matches = [];
+    }
+    for (const match of matches) {
+      let stat;
+      try {
+        stat = fs.statSync(match);
+      } catch {
+        continue;
+      }
+      if (!stat.isFile()) continue;
+      const rel = path.relative(root, match).split(path.sep).join('/');
       if (exclude) shipped.delete(rel);
       else shipped.add(rel);
     }
```

## 修复关联

fixed by `shipped-tree-dotfiles`；落地 `packages/bizsim-pack/src/lib/pack-id.mjs`（`walkPack` + `globToRegExp`，按 `files` 顺序求 shipped 集合，dot 条目计入），回归在 `tests/lib/case/pack-id.spec.mjs`。
