---
status: 已修
opened: 2026-11-18
severity: P1
fix: pack-identity-surface
review: agent
reviewed: 2026-11-18
reviewer: subagent:ee4a4667-7a48-4dc1-924a-1a71c46b2962
review_note: backlog:prove-red BUG-118 RED then GREEN (not ok 1 - the identity digest covers only the files the artifact ships); independent review PASS WITH FINDINGS (dotfile glob, vacuous CHANGELOG line, re-include untested) — dotfiles kept as a documented limit (globSync has no options overload in the pinned types; both sides agree), the regression now edits the re-included bundle; source and installed digests equal; full verify 21 gates PASS
---

# BUG-118: the pack identity digest covers files the artifact does not ship

## 症状

`pack-runtime-surface` 让 tarball 只带 `src/client/client.js`（不再带 19 个 client 源码）
且不带 `CHANGELOG.md`。此后完整 `pnpm verify` 的 `pack-install` 红：

```
tarball install changed pack identity:
source 48984e02…, installed cba4e6c9…
```

[checks/release/profile-smoke.mjs](../../checks/release/profile-smoke.mjs) 比较源树的
`packIdentity` 与安装副本的 `packIdentity`；两者本应描述**同一个发布物**，现在却描述
"checkout 的全部文件" vs "tarball 的文件"，所以必然不等。

违反的契约：[distribution](../../openspec/specs/distribution/spec.md) 的
"Pack identity records behavior and assets separately"：identity 是"the complete installed
surface"的摘要，安装副本与源必须一致；以及 [68-distribution](../../docs/guides/68-distribution.md)
"the tarball is the runtime surface"。

## 根因

`packages/bizsim-pack/src/lib/pack-id.mjs` 的 `SURFACE`/`BEHAVIOR_SURFACE`/`ASSETS_SURFACE`
用目录名（`src`、`scripts`、`presets`、`scaffold`）收集**所有**文件，不看
`package.json#files`；`digestOf` 对收集到的文件全量 hash。于是：
- `src/client/*.mjs`（19 个）在源树里、不在 tarball 里 → 摘要不同；
- `CHANGELOG.md` 不在任何 surface 里（root 文件），无影响；
- 任何未来的 `files` 排除都会再次让 identity 与 artifact 脱节。

Owner：`packages/bizsim-pack/src/lib/pack-id.mjs`。Boundary：`behaviorDigest` 仍只覆盖
`package.json`/`cordis.patch.yml`/`presets/`/`src/`/`scripts/`，`assetsDigest` 仍只覆盖
`scaffold/`；真实代码/资产改动仍移动对应摘要；同一版本下源与安装副本相等。
Falsifier：安装同一 tarball 后 identity 相等，这个观察就不成立。

## 复现

```sh
DSH_BIN="$(type -P dsh)" pnpm verify           # pack-install: tarball install changed pack identity
node --input-type=module -e "
import { packIdentity } from './packages/bizsim-pack/src/lib/pack-id.mjs';
console.log(packIdentity().digest);
"
```

或用两个目录模拟：源树 vs 去掉 `src/client/*.mjs` 的副本，`digest` 不等，而两者
`exports` 与运行行为相同。

## 本该红的检查

`pack-install`（`profile-smoke.mjs`）已经抓到了——它是本卡的红面。缺的不是新检查，而是
identity 的定义：它应覆盖"发布物"，不是"checkout"。

## 修复编组

- 编组: solo
- 不并组: BUG-106/107 是发布物内容（已归档）；本卡是 identity 的输入集合，owner 在 `pack-id.mjs`。

## 修好判据

- 永久回归: `tests/lib/case/pack-id.spec.mjs` :: `the identity digest covers only the files the artifact ships`
  同时保持 `behaviorDigest`/`assetsDigest` 的分离与"scaffold 改动只动 assets"的既有断言；
  源树与"去掉被排除文件"的副本摘要相等；对被包含文件的改动仍然变化。

## 红绿证据

- 先红: `node --test --test-name-pattern="the identity digest covers only the files the artifact ships" tests/lib/case/pack-id.spec.mjs` -> 删掉 `src/client/*.mjs`（保留 client.js）与 CHANGELOG 后 digest/behaviorDigest 仍变化（安装副本与源树 identity 不等）
- 后绿: 同一命令 -> pass；`node --test tests/lib/case/pack-id.spec.mjs` 5 pass；完整 `pnpm verify` 的 `pack-install` identity guard 通过
- 变异: `pnpm backlog:prove-red BUG-118-pack-identity-checkout-surface`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/pack-id.mjs a/packages/bizsim-pack/src/lib/pack-id.mjs
index aa6e046..4acd688 100644
--- b/packages/bizsim-pack/src/lib/pack-id.mjs
+++ a/packages/bizsim-pack/src/lib/pack-id.mjs
@@ -40,47 +40,12 @@ function collect(root, rel, out) {
  * key order and trailing newline on install, and the identity must describe the
  * semantic surface rather than the packager's formatting.
  */
-/**
- * The files the artifact ships, from `package.json#files` in order (`!` entries
- * remove, later entries re-include), plus the manifest itself. The identity
- * describes the installed surface, so a file the pack does not carry must not
- * move a digest (BUG-118).
- */
-function shippedFiles(root, manifest) {
-  const shipped = new Set(['package.json']);
-  for (const entry of Array.isArray(manifest.files) ? manifest.files : []) {
-    const pattern = String(entry);
-    const exclude = pattern.startsWith('!');
-    const glob = exclude ? pattern.slice(1) : pattern;
-    let matches = [];
-    try {
-      matches = fs.globSync(path.join(root, glob), { dot: true });
-    } catch {
-      matches = [];
-    }
-    for (const match of matches) {
-      let stat;
-      try {
-        stat = fs.statSync(match);
-      } catch {
-        continue;
-      }
-      if (!stat.isFile()) continue;
-      const rel = path.relative(root, match).split(path.sep).join('/');
-      if (exclude) shipped.delete(rel);
-      else shipped.add(rel);
-    }
-  }
-  return shipped;
-}
-
-function digestOf(root, manifest, surface, shipped = shippedFiles(root, manifest)) {
+function digestOf(root, manifest, surface) {
   const files = [];
   for (const rel of surface) collect(root, rel, files);
-  const kept = files.filter((rel) => shipped.has(rel));
-  kept.sort();
+  files.sort();
   const hash = crypto.createHash('sha256');
-  for (const rel of kept) {
+  for (const rel of files) {
     hash.update(rel, 'utf8');
     hash.update('\0');
     if (rel === 'package.json') hash.update(stableStringify(manifest));
```

## 修复关联

fixed by `pack-identity-surface`；落地 `packages/bizsim-pack/src/lib/pack-id.mjs`（`shippedFiles` 按 `package.json#files` 顺序求 shipped 集合，`digestOf` 只 hash 交集；`behavior`/`assets` 根不变），回归在 `tests/lib/case/pack-id.spec.mjs`。直接受害者：`pack-install`（`checks/release/profile-smoke.mjs`）的 identity guard。
