---
status: 已修
opened: 2026-12-03
severity: P2
fix: case-copy-lock-filter-and-export-excl
review: agent
reviewed: 2026-12-03
reviewer: subagent:ffe3b405-d618-459d-b526-7323196f27a1
review_note: independent review PASS; backlog:prove-red BUG-390-adopt-fails-on-locked-source-and-leaks-reclaim-files RED then GREEN
---

# BUG-390: bsim adopt fails copy verification on locked source cases and adopt/export copy .bsim.lock.reclaim residue

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。分诊建议：`.bsim.lock.reclaim` 过滤面与 `BUG-366` 同族，可评估并组。

## 症状

1. **持锁源案件上 `bsim adopt` 必然误报拷贝校验失败**：当外部源案件存在 `.bsim.lock` 时，`case-adopt.mjs` 调用未排除 `EXCLUDED` 的 `countRegularTree(source)`（计得 `50/56611`），再与跳过了 `.bsim.lock` 的拷贝结果（`49/56593`）对比，直接失败：`exit 2, bsim: copy verification failed (50/56611 -> 49/56593); nothing adopted`。
2. **`adopt` 与 `export` 均复制 `.bsim.lock.reclaim` 锁残留**：源案件存在 `.bsim.lock.reclaim`（或 `.bsim.lock.stale-*`）时，`bsim adopt` 将其原样复制进新案件，`bsim export` 将其打进导出 `.tar` 与 `manifest.json`。

预期行为出处：`openspec/specs/run/lifecycle/spec.md` §Export and import transfer verifiable cases without DSH session logs or pointers；`packages/bizsim-pack/src/lib/case-adopt.mjs`、`case-export.mjs`（瞬态锁/回收文件不得污染拷贝或导致误报）。

## 根因

- **trigger**：源案件存在 `.bsim.lock`、`.bsim.lock.reclaim` 或 `.bsim.lock.stale-*` 等瞬态锁/回收文件时执行 `bsim adopt` 或 `bsim export`。
- **mechanism**：`packages/bizsim-pack/src/lib/case-ops.mjs::countRegularTree` 未接收排除集/匹配器，导致 `case-adopt.mjs::copyCaseInto` 拷贝前把 `.bsim.lock` 计入总数、拷贝后因 `EXCLUDED` 跳过 `.bsim.lock` 而必报 `copy verification failed`；同时 `case-adopt.mjs`（`EXCLUDED`）与 `case-export.mjs`（`SKIP_NAMES`）只排除字面 `.bsim.lock`，漏掉 `.bsim.lock.reclaim`、`.bsim.lock.stale-*`、`.bsim.lock.*.tmp` 等同族瞬态锁文件，使其泄漏进新案件或导出 `.tar`/manifest。
- **owner**：`packages/bizsim-pack/src/lib/case-ops.mjs`（共享 `isTransientLockName` + `countRegularTree`/`copyCaseFiltered` 排除匹配）、`packages/bizsim-pack/src/lib/case-adopt.mjs`、`packages/bizsim-pack/src/lib/case-export.mjs`。
- **boundary**：普通案件常规文件（含校验计数不匹配时拒绝 adopt 的故障路径）与既有 `EXCLUDED`/`SKIP_NAMES`/symlink 拒绝规则保持不变。
- **falsifier**：反向补丁撤回 `countRegularTree` 的排除参数及 `isTransientLockName` 过滤，含 `.bsim.lock` + `.bsim.lock.reclaim` 源案件的 adopt/export 回归立即变红。

## 复现

```sh
node --test --test-name-pattern="adopt and export exclude transient lock and reclaim files without failing copy verification" tests/lib/case/adopt.spec.mjs
```

## 本该红的检查

- **space**：`tests/lib/case/adopt.spec.mjs` 与 `tests/lib/case/case-export.spec.mjs` 未构造含 `.bsim.lock`/`.bsim.lock.reclaim`/`.bsim.lock.stale-*` 的源案件夹具。

## 修复编组

- 编组: cluster
- 共同契约: Case transfer/copy operations (`run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`) share one transient-lock exclusion rule (`isTransientLockName`) and atomic non-overwrite target publication (`withExternalCaseOutput`)
- 同组: BUG-390-adopt-fails-on-locked-source-and-leaks-reclaim-files, BUG-391-export-concurrent-overwrites-target-without-force
- 不并组: BUG-366 (belongs to Cluster C8 `migrate-case` + stale manuals upgrade chain, though it will reuse `isTransientLockName`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/case/adopt.spec.mjs :: adopt and export exclude transient lock and reclaim files without failing copy verification
- 边界保持绿：损坏拷贝仍报 `copy verification failed`，正常导出/导入清单校验保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="adopt and export exclude transient lock and reclaim files without failing copy verification" tests/lib/case/adopt.spec.mjs` -> FAIL (`Error: copy verification failed (5/74 -> 4/61); nothing adopted`)
- 后绿: 同一命令 -> pass (1/1); 6 套 case/adopt/export/tar/pack 套件 67/67 pass
- 变异: `pnpm backlog:prove-red BUG-390-adopt-fails-on-locked-source-and-leaks-reclaim-files`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/case-adopt.mjs
+++ b/packages/bizsim-pack/src/lib/case-adopt.mjs
@@ -3,7 +3,6 @@ import {
   assertNoSymlinks,
   copyCaseFiltered,
   countRegularTree,
-  isTransientLockName,
   pathExists,
   withStagedCaseDir,
   writeKernelFile,
@@ -24,9 +23,9 @@ export function copyCaseInto(source, target, deps = {}) {
   if (pathExists(target)) throw new Error(`target already exists: ${target}`);
   assertNoSymlinks(source, { label: 'adopt source' });
 
-  const before = countRegularTree(source, { excluded: EXCLUDED, excludeMatch: isTransientLockName });
+  const before = countRegularTree(source);
   withStagedCaseDir({ target, prefix: '.adopt-', deps }, (staging) => {
-    copyCaseFiltered(source, staging, { excluded: EXCLUDED, excludeMatch: isTransientLockName, cp: deps.cp });
+    copyCaseFiltered(source, staging, { excluded: EXCLUDED, cp: deps.cp });
     const after = countRegularTree(staging);
     if (after.files !== before.files || after.bytes !== before.bytes) {
       throw new Error(`copy verification failed (${before.files}/${before.bytes} -> ${after.files}/${after.bytes}); nothing adopted`);
```

## 修复关联

- 修复 change：`case-copy-lock-filter-and-export-excl`
- 落地系统路径：`packages/bizsim-pack/src/lib/case-ops.mjs`、`packages/bizsim-pack/src/lib/case-adopt.mjs`、`packages/bizsim-pack/src/lib/case-export.mjs`
- 回归测试：`tests/lib/case/adopt.spec.mjs`、`tests/cli/adopt.e2e.mjs`、`tests/cli/export.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：在 `case-ops.mjs` 抽离单一 `isTransientLockName` 谓词，统一用于 `countRegularTree`、`copyCaseFiltered` 与 `case-export.mjs` 的 `collectCaseFiles`，消除 `adopt` 计数与拷贝口径分裂及 `.bsim.lock.reclaim`/`.stale-*` 泄漏。
- 关联开放卡：`_backlog/bugs/BUG-366-migrate-case-copies-lock-reclaim-and-stale-manuals.md`
