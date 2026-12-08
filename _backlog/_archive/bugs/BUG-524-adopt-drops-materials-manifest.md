---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-case-io-containment-and-transfer
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:25f7139c-ce96-4335-b797-2a4aacd6f579
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit f7ea6450)
---

# BUG-524: bsim adopt silently drops input/materials/manifest.json and --move permanently destroys it

## 症状

经 `bsim ingest` + `bsim init --inbox` 创建的案件包含 `input/materials/manifest.json`（记录原始文档来源、SHA256 与转换元数据）。执行 `bsim adopt <case> --workspace <ws2>` 时，目标案件缺失 `input/materials/manifest.json`；若携带 `--move`，源案件被删除，导致摄取清单永久丢失。

## 根因

`case-adopt.mjs` 定义 `EXCLUDED = new Set(['.bsim.lock', 'node_modules', '.git', 'manifest.json'])` 本意仅跳过导出根清单，但 `case-ops.mjs` 的 `countRegularTree` 与 `copyCaseFiltered` 均按 `entry.name` / `path.basename(src)` 过滤 `!excluded.has(base)`。因此嵌套路径 `input/materials/manifest.json` 也被静默跳过，且 `before/after` 文件计数一致不触发校验失败。

- Boundary：案件根目录的导出 `manifest.json` 在 `adopt` 时仍应排除；`input/materials/manifest.json` 与其他正常材料文件必须完整保留。
- Falsification：若 `bsim adopt --workspace <ws2>` 后 `<ws2>/runs/case-*/input/materials/manifest.json` 存在且与源一致，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug524-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const env = { ...process.env, DSH_HOME: "", BSIM_HOME: "", BSIM_WORKSPACE: "" };
const bp = path.join(root, "plan.md");
fs.writeFileSync(bp, "# Expansion Plan\nRevenue is $10M in 2026.\n");
const ws1 = path.join(root, "ws1"); const ws2 = path.join(root, "ws2");
fs.mkdirSync(ws1); fs.mkdirSync(ws2);
const ing = JSON.parse(spawnSync(process.execPath, [cli, "ingest", bp, "--workspace", ws1, "--json"], { encoding: "utf8", env }).stdout);
spawnSync(process.execPath, [cli, "init", "--workspace", ws1, "--inbox", ing.inboxRel, "--type", "quick_review", "--slug", "m1"], { encoding: "utf8", env });
const c1 = path.join(ws1, "runs", "case-m1");
const beforeManifest = fs.existsSync(path.join(c1, "input/materials/manifest.json"));
const rAdopt = spawnSync(process.execPath, [cli, "adopt", c1, "--workspace", ws2, "--move"], { encoding: "utf8", env });
const c2 = path.join(ws2, "runs", "case-m1");
console.log(JSON.stringify({ adoptExit: rAdopt.status, beforeManifest, afterManifest: fs.existsSync(path.join(c2, "input/materials/manifest.json")), srcExists: fs.existsSync(c1) }));
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`{"adoptExit":0,"beforeManifest":true,"afterManifest":false,"srcExists":false}`。

## 本该红的检查

`tests/lib/case/adopt.spec.mjs` 仅测试了普通单文件 `bsim init --bp` 案件的 `adopt`，未覆盖 `ingest` + `--inbox` 产生的 `input/materials/manifest.json` 在 `copyCaseInto` 中是否完整保留。

## 修复编组

- 编组: cluster (fix-case-io-containment-and-transfer)
- 共同契约: 案件目录边界（`paths.mjs`）与迁移/归档导入导出（`case-adopt.mjs` / `case-ops.mjs` / `case-tar.mjs` / `case-export.mjs`）必须一致守住 G17/G18  containment 与路径唯一性，同时仅在根级排除导出 `manifest.json` 而不误伤子路径文件。
- 同组: BUG-529-paths-g18-backslash-and-external-symlink-bypass, BUG-524-adopt-drops-materials-manifest, BUG-527-import-case-case-insensitive-collision

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/case/adopt.spec.mjs :: copyCaseInto preserves input materials manifest while excluding root manifest json
- Boundary: copyCaseInto still excludes stray case-root manifest.json and transient lock files

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="copyCaseInto preserves input materials manifest while excluding root manifest json" tests/lib/case/adopt.spec.mjs` -> AssertionError: false !== true
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-524-adopt-drops-materials-manifest`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/case-adopt.mjs
+++ b/packages/bizsim-pack/src/lib/case-adopt.mjs
@@ -18,16 +18,15 @@ import {
  * a test can force the failure paths without a permission trick or a platform
  * assumption.
  */
-const EXCLUDED = new Set(['.bsim.lock', 'node_modules', '.git']);
-const EXCLUDED_REL = new Set(['manifest.json']);
+const EXCLUDED = new Set(['.bsim.lock', 'node_modules', '.git', 'manifest.json']);
 
 export function copyCaseInto(source, target, deps = {}) {
   if (pathExists(target)) throw new Error(`target already exists: ${target}`);
   assertNoSymlinks(source, { label: 'adopt source' });
 
-  const before = countRegularTree(source, { excluded: EXCLUDED, excludedRel: EXCLUDED_REL, excludeMatch: isTransientLockName });
+  const before = countRegularTree(source, { excluded: EXCLUDED, excludeMatch: isTransientLockName });
   withStagedCaseDir({ target, prefix: '.adopt-', deps }, (staging) => {
-    copyCaseFiltered(source, staging, { excluded: EXCLUDED, excludedRel: EXCLUDED_REL, excludeMatch: isTransientLockName, cp: deps.cp });
+    copyCaseFiltered(source, staging, { excluded: EXCLUDED, excludeMatch: isTransientLockName, cp: deps.cp });
     const after = countRegularTree(staging);
     if (after.files !== before.files || after.bytes !== before.bytes) {
       throw new Error(`copy verification failed (${before.files}/${before.bytes} -> ${after.files}/${after.bytes}); nothing adopted`);
--- a/packages/bizsim-pack/src/lib/case-ops.mjs
+++ b/packages/bizsim-pack/src/lib/case-ops.mjs
@@ -60,18 +60,17 @@ export function isTransientLockName(name) {
 /**
  * Count regular files and total bytes below `dir`, skipping symlinks and excluded entries.
  * @param {string} dir
- * @param {{ excluded?: Set<string>, excludedRel?: Set<string>, excludeMatch?: ((name: string) => boolean) | null }} [options]
+ * @param {{ excluded?: Set<string>, excludeMatch?: ((name: string) => boolean) | null }} [options]
  */
-export function countRegularTree(dir, { excluded = new Set(), excludedRel = new Set(), excludeMatch = null } = {}) {
+export function countRegularTree(dir, { excluded = new Set(), excludeMatch = null } = {}) {
   let files = 0;
   let bytes = 0;
-  const walk = (current, rel = '') => {
+  const walk = (current) => {
     for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
-      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
-      if (excluded.has(entry.name) || excludedRel.has(childRel) || (typeof excludeMatch === 'function' && excludeMatch(entry.name))) continue;
+      if (excluded.has(entry.name) || (typeof excludeMatch === 'function' && excludeMatch(entry.name))) continue;
       if (entry.isSymbolicLink()) continue;
       const full = path.join(current, entry.name);
-      if (entry.isDirectory()) walk(full, childRel);
+      if (entry.isDirectory()) walk(full);
       else if (entry.isFile()) {
         files += 1;
         bytes += fs.statSync(full).size;
@@ -130,16 +129,15 @@ export function copyCaseTree(source, target, { skipNames = new Set(), skipTmp =
  * Copy a directory tree through an optional test seam (`cp`).
  * @param {string} source
  * @param {string} staging
- * @param {{ excluded?: Set<string>, excludedRel?: Set<string>, excludeMatch?: ((name: string) => boolean) | null, cp?: typeof fs.cpSync }} [options]
+ * @param {{ excluded?: Set<string>, excludeMatch?: ((name: string) => boolean) | null, cp?: typeof fs.cpSync }} [options]
  */
-export function copyCaseFiltered(source, staging, { excluded = new Set(), excludedRel = new Set(), excludeMatch = null, cp = fs.cpSync } = {}) {
+export function copyCaseFiltered(source, staging, { excluded = new Set(), excludeMatch = null, cp = fs.cpSync } = {}) {
   cp(source, staging, {
     recursive: true,
     filter: (src) => {
       if (src === source) return true;
       const base = path.basename(src);
-      const rel = path.relative(source, src).split(path.sep).join('/');
-      return !excluded.has(base) && !excludedRel.has(rel) && !(typeof excludeMatch === 'function' && excludeMatch(base));
+      return !excluded.has(base) && !(typeof excludeMatch === 'function' && excludeMatch(base));
     },
   });
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-case-io-containment-and-transfer/proposal.md`
- `packages/bizsim-pack/src/lib/case-adopt.mjs` (`copyCaseInto`)
- `packages/bizsim-pack/src/lib/case-ops.mjs` (`countRegularTree`, `copyCaseFiltered`)
- `tests/lib/case/adopt.spec.mjs`
