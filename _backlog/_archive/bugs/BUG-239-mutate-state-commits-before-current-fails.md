---
status: 已修
opened: 2026-11-23
severity: P1
fix: state-compass-atomicity
review: agent
reviewed: 2026-11-23
reviewer: subagent:bebe5888-ef50-41a3-ae33-cd72292b84e4
review_note: backlog:prove-red BUG-239 RED then GREEN; subagent review PASS
---

# BUG-239: mutate-state-commits-before-current-fails

## 症状

当 `frame/GOAL.md`（或 `RUN.md` / `deliverables/FINAL.md`）存在越界软链（`G18`）或被替换为目录（`EISDIR`）等导致 `deriveCompass` 抛错的损坏时，调用 `mutateState(runDir, draft => { draft.phase = 'framed'; })` 会**抛出异常**（调用方以为事务失败），但磁盘上的 `state.json` **已经被修改并提交**（`phase` 已变成 `'framed'`、`revision` 已 `+1`），同时 `CURRENT.md` 仍停留在旧阶段（`- phase: intake`），违反 `CHARTER.md`（§2 One state writer）与 `openspec/specs/run-protocol/spec.md#L445-L452` 对 `CURRENT.md` 与 `state.json` 必须同步派生、失败写不得半提交的要求。

实测输出：
- 对将 `frame/GOAL.md` 改为指向 case 外文件的 run 执行 `mutateState(runDir, s => { s.phase = 'framed'; })`：
  - 抛出 `GrammarError: G18: symlink .../frame/GOAL.md -> .../outside.md leaves the case root (...)`
  - 紧接着 `readState(runDir).phase === 'framed'`，`CURRENT.md` 仍包含 `- phase: intake`。

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: 对一个 `state.json` 仍可写、但 `deriveCompass` 依赖的 case 文件（如 `frame/GOAL.md` 被替换为 escaping symlink 或目录）存在读故障的 case，调用 `mutateState`。
- **mechanism**: `packages/bizsim-pack/src/lib/state.mjs` 的 `mutateState`（`withLock` 内）先执行 `writeStateAtomic(runDir, next)` 持久化新 `state.json`，再调用 `writeCurrent(runDir, next)` -> `deriveCompass(runDir, next)` -> `postureSummary` / `finalFile`；一旦 `deriveCompass` 抛出 `GrammarError` / `EISDIR`，`state.json` 已经无法回滚地落盘而 `CURRENT.md` 未更新，且 `withLock` 向调用方抛出异常，造成“外层报告失败、内层状态已推进且双文件分裂”。
- **owner**: `packages/bizsim-pack/src/lib/state.mjs` 中的 `mutateState`。
- **boundary**: 正常 `frame/GOAL.md`、`RUN.md`、`deliverables/FINAL.md` 可读且在 case 内的 `mutateState` 仍必须单锁原子更新 `state.json` 与 `CURRENT.md`；当先计算 `deriveCompass(runDir, next)` 再写盘、或对 `CURRENT.md` 失败做可控处理时，失败路径不得留下半提交状态。
- **falsifier**: 在 `writeStateAtomic(runDir, next)` 之前先执行 `const compass = deriveCompass(runDir, next)`（不提前写盘），重新运行同一 repro 时 `mutateState` 仍抛出 `GrammarError`，但 `readState(runDir).phase` 仍为 `'intake'`、`revision` 不变。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';
import { mutateState, readState } from './packages/bizsim-pack/src/lib/state.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug239-'));
try {
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');
  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const outside = path.join(tmp, 'outside.md');
  fs.writeFileSync(outside, '# GOAL\n');
  fs.rmSync(path.join(runDir, 'frame', 'GOAL.md'));
  fs.symlinkSync(outside, path.join(runDir, 'frame', 'GOAL.md'));
  let threw = null;
  try { mutateState(runDir, (s) => { s.phase = 'framed'; }); } catch (e) { threw = e.message; }
  console.log({ threw, phaseAfter: readState(runDir).phase });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`threw` 非空（`G18`），而 `phaseAfter: 'framed'`。

## 本该红的检查

- **断言 / 混沌矩阵面**：`tests/lib/run/state.e2e.mjs` 与 `tests/lib/gates/adversarial-matrix.spec.mjs` 验证了 `mutateState` 的锁竞争与 `CURRENT.md` 同步，但没有构造“`writeStateAtomic` 成功而 `deriveCompass` 抛 `GrammarError`/`EISDIR`”的故障注入场景来断言失败调用不得留下已提交的 `state.json`。

## 修复编组

- 编组: solo
- 不并组: BUG-240: different contract (`publishRun` receipt order & audit row); BUG-235: different operation (`rerun` archive rotation)

## 修好判据

- 永久回归: `tests/lib/run/state.e2e.mjs` :: `mutateState does not commit state.json when deriving CURRENT.md fails`
- boundary: 正常的 `mutateState` 保持 `revision` 严格 `+1`、`CURRENT.md` 与 `state.json` 字节一致，`state.e2e.mjs` 既有断言全部保持绿色。

## 红绿证据

- 先红: `node --test --test-name-pattern="mutateState does not commit state.json when deriving CURRENT.md fails" tests/lib/run/state.e2e.mjs` -> fail (`'framed' !== 'intake'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-239-mutate-state-commits-before-current-fails`

```diff
diff --git b/packages/bizsim-pack/src/lib/state.mjs a/packages/bizsim-pack/src/lib/state.mjs
index 9086d2d9..344c6868 100644
--- b/packages/bizsim-pack/src/lib/state.mjs
+++ a/packages/bizsim-pack/src/lib/state.mjs
@@ -3,7 +3,7 @@ import path from 'node:path';
 import crypto from 'node:crypto';
 import { deriveCompass } from './navigation.mjs';
 import { packIdentity } from './pack-id.mjs';
-import { writeAtomic, writeTransaction } from './write.mjs';
+import { writeAtomic } from './write.mjs';
 import { caseFiles } from './read.mjs';
 
 export const PHASES = [
@@ -388,12 +388,8 @@ export function mutateState(runDir, mutate, options = {}) {
     mutate(next);
     next.updated_at = nowIso();
     next.revision = state.revision + 1;
-    validateState(next);
-    const compass = deriveCompass(runDir, next);
-    writeTransaction(runDir, [
-      { file: 'state.json', text: `${JSON.stringify(next, null, 2)}\n` },
-      { file: 'CURRENT.md', text: compass },
-    ]);
+    writeStateAtomic(runDir, next);
+    writeCurrent(runDir, next);
     return next;
   });
 }
```

## 修复关联

- 修复变更：`state-compass-atomicity`
- `packages/bizsim-pack/src/lib/state.mjs` (`mutateState`, `writeCurrent`)
- `packages/bizsim-pack/src/lib/navigation.mjs` (`deriveCompass`)
- `tests/lib/run/state.e2e.mjs`
