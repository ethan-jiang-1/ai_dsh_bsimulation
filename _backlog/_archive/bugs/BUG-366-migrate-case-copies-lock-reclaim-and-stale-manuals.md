---
status: 已修
opened: 2026-12-03
severity: P2
fix: upgrade-migration-and-smoke-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:196beb82-2b41-46ac-a275-07fbc17e3f78
review_note: Landed in upgrade-migration-and-smoke-integrity (6f7e610c); backlog:prove-red RED->GREEN PASS; independent review PASS
---

# BUG-366: bsim migrate-case copies .bsim.lock.reclaim residue and leaves stale old-pack manuals/resolvers

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 症状

`bsim migrate-case <src> <dst>` 在真实跨版本迁移与含锁残留源案件上暴露两个拷贝问题：
1. **锁回收残留被复制**：当源案件含 `.bsim.lock.reclaim`（或 `.bsim.lock.stale-*`）时，`migrate.mjs` 的 `SKIP` 集合仅排除 `.bsim.lock`，导致 `.bsim.lock.reclaim` 被原样复制进全新的 `<dst>` 案件中。
2. **新迁移案件立即触发 manual drift**：从真实 `0.5.5` / `0.5.3` 案件执行 `bsim migrate-case` 到 `0.5.6` 后，新案件 `state.json` 已标记为 `created_with: "dsh-bizsim-pack@0.5.6"` 与 `agent_pack.version: "0.5.6"`，但 `migrate-case` 仅刷新 `RUN.md`/`RUN_RECORD.md`，原样复制了旧版 `AGENTS.md`、`reference/*` 与旧版 `bin/bsim*`；紧接着对新迁移出的 0.5.6 案件跑 `bsim status` 立即报 `stale AGENTS.md, reference/COMMUNICATION.md, reference/OPERATIONS.md, reference/PHASES.md, reference/method-library.md`。

预期行为出处：`openspec/specs/run/lifecycle/spec.md` §A case records its agent pack and migrates or accepts compat explicitly；`packages/bizsim-pack/src/lib/state.mjs`（`.bsim.lock*` 属进程瞬态锁文件，不应随案件迁移复制）。

## 根因

- **trigger**：对含 `.bsim.lock.*` 锁残留或旧版包手册/resolver 的案件执行 `bsim migrate-case <src> <dst>`。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/migrate.mjs` 仅通过静态 `SKIP` 集合跳过 `.bsim.lock`（未复用 `case-ops.mjs::isTransientLockName`），且仅刷新 `RUN.md`/`RUN_RECORD.md` 而未刷新当前包的根手册、`reference/*` 与 `bin/bsim*`。
- **symptom**：迁移目标混入 `.bsim.lock.reclaim` 等瞬态锁残留，且 `bsim status <dst>` 立即报旧手册 drift、内置 `bin/bsim.mjs` 滞后。
- **boundary**：不修改源案件任何文件；仅在目标 staging 中过滤全部 `.bsim.lock*` 并同步当前包手册与 `bin/bsim*`。

## 复现

```sh
bash runtime/explore/c9-r2-2026-12-02/repro/06-migrate-reclaim-and-manual-drift-path.sh
# 实际：迁移目标内存在 .bsim.lock.reclaim，且 0.5.5→0.5.6 迁移后立即报 stale manuals
```

证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-06-migrate-reclaim-and-manual-drift-path.sh.log`、`runtime/explore/c9-r2-2026-12-02/evidence/part2-results.json`、`runtime/explore/c9-r2-2026-12-02/evidence/part5-results.json`。

## 本该红的检查

- `migrate-case` 测试未覆盖含 `.bsim.lock.reclaim` 的源目录，也未覆盖真实跨版本旧手册（`0.5.5→0.5.6`）迁移后的 `bsim status` 读数。

## 修复编组

- 编组: cluster
- 共同契约: 跨版本升级、accept-pack、migrate-case、pre-v11 兼容与发布冒烟全链路一致可用（Family F7）
- 同组: BUG-361, BUG-362, BUG-363, BUG-364, BUG-365, BUG-366, BUG-367
- 不并组: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`（独立未决契约 issue，待人工拍板）

## 修好判据

- 永久回归: tests/lib/case/compat.e2e.mjs :: migrate-case omits transient lock reclaim files and refreshes pack manuals and bin/bsim resolvers

## 红绿证据

- 先红: `node --test --test-name-pattern="migrate-case omits transient lock reclaim files and refreshes pack manuals and bin/bsim resolvers" tests/lib/case/compat.e2e.mjs` -> AssertionError: must not copy `.bsim.lock.reclaim` (and stale manuals + old `bin/bsim.mjs` copied verbatim)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-366-migrate-case-copies-lock-reclaim-and-stale-manuals`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs b/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
--- a/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
@@ -3,8 +3,6 @@ import { statusOf, validateFlags } from '../args.mjs';
 import {
   copyCaseTree,
   copyKernelFile,
-  isTransientLockName,
-  pathExists,
   transferCaseIdentity,
   withCaseMove,
   withStagedCaseDir,
@@ -12,11 +10,10 @@ import {
 } from '../../../src/lib/case-ops.mjs';
 import { describeSchemaRange, isSupportedSchema } from '../../../src/lib/compat.mjs';
 import { appendCheckLog } from '../../../src/lib/ledger.mjs';
-import { MANUAL_FILES, referenceFiles } from '../../../src/lib/manual.mjs';
 import { readQuestion } from '../../../src/lib/navigation.mjs';
 import { packIdentity } from '../../../src/lib/pack-id.mjs';
-import { packRoot, templateDir } from '../../../src/lib/paths.mjs';
-import { writeRunCli, writeRunMd, writeRunRecord } from '../../../src/lib/init.mjs';
+import { templateDir } from '../../../src/lib/paths.mjs';
+import { writeRunMd, writeRunRecord } from '../../../src/lib/init.mjs';
 import { nowIso, readState, writeCurrent, writeStateAtomic } from '../../../src/lib/state.mjs';
 
 const SKIP = new Set(['state.json', 'RUN.md', 'RUN_RECORD.md', 'CURRENT.md', '.bsim.lock']);
@@ -67,7 +64,7 @@ export const migrateCase = {
         return withStagedCaseDir(
           { target, prefix: `.${path.basename(target)}.migrate-`, replaceEmptyTarget: targetExists },
           (staging) => {
-            copyCaseTree(source, staging, { skipNames: SKIP, skipTmp: true, skipNamesMatch: isTransientLockName });
+            copyCaseTree(source, staging, { skipNames: SKIP, skipTmp: true });
             writeKernelFile(
               path.join(staging, 'logs/migration.json'),
               `${JSON.stringify({ schema: 1, migrated_from: source, migrated_at: new Date().toISOString() }, null, 2)}\n`,
@@ -76,20 +73,6 @@ export const migrateCase = {
             for (const name of ['RUN.md', 'RUN_RECORD.md']) {
               copyKernelFile(path.join(templateDir(), name), path.join(staging, name));
             }
-            for (const name of MANUAL_FILES) {
-              const from = path.join(packRoot(), 'scaffold', name);
-              if (pathExists(from)) copyKernelFile(from, path.join(staging, name));
-            }
-            if (pathExists(path.join(staging, 'reference/PHASES.md'))) {
-              for (const name of referenceFiles()) {
-                copyKernelFile(path.join(templateDir(), 'reference', name), path.join(staging, 'reference', name));
-              }
-            }
-            writeRunCli(staging);
-            for (const name of ['bsim.mjs', 'bsim.cmd']) {
-              const from = path.join(templateDir(), 'bin', name);
-              if (pathExists(from)) copyKernelFile(from, path.join(staging, 'bin', name));
-            }
             writeStateAtomic(staging, next);
             writeRunMd(staging, next, readQuestion(source));
             writeRunRecord(staging, next);
```

## 修复关联

- 怀疑 owner：`packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`
- 关联文件：`packages/bizsim-pack/src/lib/state.mjs`、`packages/bizsim-pack/src/lib/manual.mjs`
