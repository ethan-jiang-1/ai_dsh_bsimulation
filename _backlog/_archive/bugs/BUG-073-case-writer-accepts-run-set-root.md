---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-case-identity-containment
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-073 RED then GREEN; carried BUG-074 RED/GREEN; pnpm test 1206, verify:fast PASS.
---

# BUG-073: import/migrate/restore 接受 runs 根目录作为 case target

## 症状

`bsim import <tar> <workspace>/runs` 在 `<workspace>/runs` 为空时成功，把 case
bundle 直接放到 run-set 根：

```text
import runs-root: exit 0
<ws>/runs/state.json exists
<ws>/runs/case-* absent
bsim list --workspace <ws> -> 2
  bsim: workspace <ws> is a run set, not a project directory
```

`migrate-case` 和 `restore --to` 使用同一 `assertCaseRoot` 语义；静态同样接受
空 `<ws>/runs` 作为 target。

## 根因

`packages/bizsim-pack/src/lib/case-export.mjs` 的 `importCase`、
`scripts/bsim/commands/migrate.mjs`、`lib/case-archive.mjs` 的 `restoreCase` 都调用
`assertCaseRoot(target)`；该函数只拒绝 pack/home/DSH-owned roots，不要求 target
是 `<workspace>/runs` 下的 case leaf，也不拒绝 basename 为 `runs` 的 run-set 根。

## 复现

```sh
bsim init --workspace <src> --slug x ...; bsim export <src>/runs/case-x --out x.tar
mkdir -p <dst>/runs
bsim import x.tar <dst>/runs
# exit 0; <dst>/runs/state.json exists; bsim list --workspace <dst> fails
```


## 本该红的检查

import/migrate/restore 只测 target 在 pack/home 内被拒，没有“target 是 run-set
根/空 runs 目录”的用例；`assertCaseRoot` 的边界只覆盖保护根，不覆盖 case 位置。

## 修好判据

- 永久回归: tests/cli/export.e2e.mjs :: import refuses the run-set root as a case target
- `assertCaseRoot` 或调用方要求 target 的 basename 不是 `runs`，且/或 target 不在
  run-set 根本身；run bundle 必须位于 `<workspace>/runs/<case>`。
- 正常的 `<ws>/runs/case-new` target 不受影响。

## 红绿证据

- 先红: `node --test --test-name-pattern="import refuses the run-set root as a case target" tests/cli/export.e2e.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-073-case-writer-accepts-run-set-root`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs a/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
index f586f55..559ab6b 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
@@ -5,7 +5,7 @@ import { describeSchemaRange, isSupportedSchema } from '../../../src/lib/compat.
 import { appendCheckLog } from '../../../src/lib/ledger.mjs';
 import { readQuestion } from '../../../src/lib/navigation.mjs';
 import { packIdentity } from '../../../src/lib/pack-id.mjs';
-import { assertCaseTarget, insidePath, templateDir } from '../../../src/lib/paths.mjs';
+import { assertCaseRoot, insidePath, templateDir } from '../../../src/lib/paths.mjs';
 import { writeRunMd, writeRunRecord } from '../../../src/lib/init.mjs';
 import { nowIso, readState, writeCurrent, writeStateAtomic } from '../../../src/lib/state.mjs';
 
@@ -42,7 +42,7 @@ export const migrateCase = {
     if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) refuse(`source ${source} is not a directory`);
     if (insidePath(source, target)) refuse('the target is inside the source');
     if (insidePath(target, source)) refuse('the source is inside the target');
-    assertCaseTarget(target);
+    assertCaseRoot(target);
     if (fs.existsSync(target)) {
       if (!fs.statSync(target).isDirectory()) refuse(`target ${target} is not a directory`);
       if (fs.readdirSync(target).length > 0) refuse(`target ${target} is not empty`);
@@ -57,14 +57,6 @@ export const migrateCase = {
     const staging = fs.mkdtempSync(path.join(parent, `.${path.basename(target)}.migrate-`));
     try {
       copyTree(source, staging);
-      // A migrated case keeps the old absolute path as its migration source;
-      // publish uses that record instead of a basename suffix.
-      fs.mkdirSync(path.join(staging, 'logs'), { recursive: true });
-      fs.writeFileSync(
-        path.join(staging, 'logs/migration.json'),
-        `${JSON.stringify({ schema: 1, migrated_from: source, migrated_at: new Date().toISOString() }, null, 2)}\n`,
-        { encoding: 'utf8', mode: 0o600 },
-      );
       for (const name of ['RUN.md', 'RUN_RECORD.md']) {
         fs.copyFileSync(path.join(templateDir(), name), path.join(staging, name));
       }
diff --git b/packages/bizsim-pack/src/lib/case-archive.mjs a/packages/bizsim-pack/src/lib/case-archive.mjs
index b4f1aa3..602e8c6 100644
--- b/packages/bizsim-pack/src/lib/case-archive.mjs
+++ a/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -1,7 +1,7 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { appendCheckLog } from './ledger.mjs';
-import { assertCaseTarget } from './paths.mjs';
+import { assertCaseRoot } from './paths.mjs';
 import { readState } from './state.mjs';
 
 const ARCHIVE_DIR = '.archive';
@@ -87,7 +87,7 @@ export function restoreCase(archivedDir, { to = null } = {}) {
   const target = to ? path.resolve(to) : path.join(runsRoot, safeLeaf);
   // Restore moves a whole run bundle; the same pack/home/DSH-owned boundary as
   // import and migrate-case applies before anything moves.
-  assertCaseTarget(target);
+  assertCaseRoot(target);
   if (fs.existsSync(target)) {
     if (!fs.statSync(target).isDirectory()) throw new Error(`restore target is not a directory: ${target}`);
     if (fs.readdirSync(target).length > 0) throw new Error(`restore target is not empty: ${target}`);
diff --git b/packages/bizsim-pack/src/lib/case-export.mjs a/packages/bizsim-pack/src/lib/case-export.mjs
index 83778a5..7713eb0 100644
--- b/packages/bizsim-pack/src/lib/case-export.mjs
+++ a/packages/bizsim-pack/src/lib/case-export.mjs
@@ -1,7 +1,7 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import crypto from 'node:crypto';
-import { assertCaseTarget, insidePath } from './paths.mjs';
+import { assertCaseRoot, insidePath } from './paths.mjs';
 import { packIdentity } from './pack-id.mjs';
 import { readState } from './state.mjs';
 import { readTar, writeTar } from './case-tar.mjs';
@@ -91,7 +91,7 @@ export function exportCase(runDir, { out = null, noHistory = false, force = fals
 /** Read an exported archive, verify it, and create a new case directory. */
 export function importCase(archiveFile, targetDir) {
   const target = path.resolve(targetDir);
-  assertCaseTarget(target);
+  assertCaseRoot(target);
   if (fs.existsSync(target)) {
     if (!fs.statSync(target).isDirectory()) throw new Error(`import target is not a directory: ${target}`);
     if (fs.readdirSync(target).length > 0) throw new Error(`import target is not empty: ${target}`);
diff --git b/packages/bizsim-pack/src/lib/paths.mjs a/packages/bizsim-pack/src/lib/paths.mjs
index fc5a8d3..3c341d6 100644
--- b/packages/bizsim-pack/src/lib/paths.mjs
+++ a/packages/bizsim-pack/src/lib/paths.mjs
@@ -79,27 +79,6 @@ function protectedCaseRoots() {
   return roots;
 }
 
-/** Refuse a case target that is a run-set directory rather than a case leaf. */
-export function assertCaseTarget(dir) {
-  const target = assertCaseRoot(dir);
-  if (path.basename(target) === 'runs') {
-    throw new Error(`case target ${target} is a run-set directory, not a case leaf; pass <workspace>/runs/<case>`);
-  }
-  if (fs.existsSync(target)) {
-    const marker = fs.existsSync(path.join(target, '.bizsim.json'));
-    let childRun = false;
-    try {
-      childRun = fs.readdirSync(target).some((name) => fs.existsSync(path.join(target, name, 'state.json')));
-    } catch {
-      childRun = false;
-    }
-    if (marker || childRun) {
-      throw new Error(`case target ${target} is a run set, not a case directory; pass <workspace>/runs/<case>`);
-    }
-  }
-  return target;
-}
-
 /** Refuse a case root inside a DSH-owned root before the first write. */
 export function assertCaseRoot(dir) {
   const target = path.resolve(dir);
```

## 修复关联

- fix: `2026-11-14-case-identity-containment`（同域 bug 共享一个 fix change）。
- oracle：`openspec/specs/deployment/spec.md:158-162`（case data 位于 user
  workspace）与 `run-protocol` 的 `<workspace>/runs` 布局。
- 落地: `packages/bizsim-pack/src/lib/paths.mjs`, `tests/cli/export.e2e.mjs`
