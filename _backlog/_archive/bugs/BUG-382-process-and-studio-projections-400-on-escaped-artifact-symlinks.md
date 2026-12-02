---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-projection-symlink-degradation
review: agent
reviewed: 2026-12-02
reviewer: subagent:11934359-aaf5-4752-bf4d-98ff02113420
review_note: independent review PASS; backlog:prove-red BUG-382 RED then GREEN
---

# BUG-382: Escaped symlinks on 6 non-ledger artifacts crash detail=process (6/6), detail=studio (3/6), and default projection (5/6) with HTTP 400

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C2（`runtime/explore/c2-r2-2026-12-02/`）。分诊建议：与 `BUG-351`（仅覆盖 `decisions/DECISIONS.md` 的 `countTableRows`）编组同修。

## 症状

对 6 个非账本产物放置逃出案件根的 symlink，在真实 `dsh web --port 0` 上请求 `/bizsim/projection`（0 字节外部内容泄漏，但整条投影路由崩溃为 `HTTP 400 {"error":"G18: symlink ... leaves the case root (...)"}`）：
- `frame/GOAL.md`：default `200`、**`detail=process` `400`**、**`detail=studio` `400`**
- `basis/BASIS.md`：**default `400`**、**`detail=process` `400`**、`detail=studio` `200`
- `scenarios/SCENARIOS.md`：**default `400`**、**`detail=process` `400`**、**`detail=studio` `400`**
- `assessment/ASSESSMENT.md`：**default `400`**、**`detail=process` `400`**、`detail=studio` `200`
- `panel/verdicts`：**default `400`**、**`detail=process` `400`**、**`detail=studio` `400`**
- `pev/a`：**default `400`**、**`detail=process` `400`**、`detail=studio` `200`

预期行为出处：`openspec/specs/cockpit/projection/spec.md`（"`detail=process` SHALL return a bounded, read-only process document ... without throwing on unreadable artifacts"）；`docs/architecture/cockpit.md`（单段不可读应局部降级并记入 `errors[]`，而非整条投影失败）。

## 根因

- **trigger**：案件内的 6 类非账本产物（`frame/GOAL.md`、`basis/BASIS.md`、`scenarios/SCENARIOS.md`、`assessment/ASSESSMENT.md`、`panel/verdicts`、`pev/a`，以及 `assessment/DECISIONS.md`、`human/FEEDBACK.md`、`candidates/<id>/pev/c`）被替换为逃出案件根的 symlink。
- **mechanism**：`caseFiles(runDir).exists()` 与 `.kind()` 在触及文件系统前调用 `assertContainedPath` 并直接抛出 `GrammarError (G18)`；`packages/bizsim-pack/src/cockpit/projection.mjs`（`panelStats`、`hasIteration`、`evidenceState`、`pendingHitl`/`refusal` 中的 `retryExhausted` 与 `pendingBlockRequest`）、`packages/bizsim-pack/src/cockpit/process.mjs`（`readVerdicts`、`phaseArtifacts`、`buildProcessDetail` 中的 `retryExhausted`）、`packages/bizsim-pack/src/cockpit/studio.mjs`（`readSectionTableSafe`、`readVerdicts`）以及 `packages/bizsim-pack/src/lib/brief-readiness.mjs`（`judgmentState`、`processState`）均在 `try/catch` 之外调用 `files.exists`/`files.kind`/`files.list`。
- **symptom**：单产物逃逸 symlink 导致 `buildProjection`（5/6）、`buildProcessDetail`（6/6）与 `buildStudioDetail`（3/6）直接抛 G18 崩溃，`/bizsim/projection` 整条路由返回 HTTP 400，而非局部降级记入 `errors[]` 并返回 200。

## 复现

```sh
# 独立复现：在临时案件内将 frame/GOAL.md 等产物替换为指向案件外文件的 symlink，调用 buildProjection/buildProcessDetail/buildStudioDetail
node --test --test-name-pattern="escaped symlinks on non-ledger artifacts degrade partially across default, process, and studio projections without leaking target content" tests/lib/cockpit/cockpit-process.spec.mjs
# 未修前：detail=process 6/6 THROW(G18)、detail=studio 3/6 THROW(G18)、default 5/6 THROW(G18)
```

## 本该红的检查

- `BUG-351` 仅覆盖了 `decisions/DECISIONS.md`；投影三模块（`projection`/`process`/`studio`）缺少对全部产物逃逸 symlink 的局部降级负向矩阵测试。

## 修复编组

- 编组: cluster
- 共同契约: 单个产物发生 containment/symlink 拒绝（G18）时，投影三模块应局部降级并将问题记入 `errors[]` 且不泄漏外部内容，不得使整条路由 400
- 同组: BUG-351
- 不并组: BUG-379, BUG-380, BUG-381, BUG-383 (HTTP route containment & error-status contract, handled separately)

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs :: escaped symlinks on non-ledger artifacts degrade partially across default, process, and studio projections without leaking target content`
- 边界条件: 逐一替换 `frame/GOAL.md`、`basis/BASIS.md`、`scenarios/SCENARIOS.md`、`assessment/ASSESSMENT.md`、`panel/verdicts`、`pev/a`（外加 `assessment/DECISIONS.md`、`human/FEEDBACK.md`、`candidates/C1/pev/c`）为指向案件外 canary 文件/目录的 symlink，断言 `buildProjection`/`buildProcessDetail`/`buildStudioDetail` 全部不抛错、对应段降级、受影响路径记入 `errors[]` 且 0 字节外部 canary 出现在序列化结果中。

## 红绿证据

- 先红: `node --test --test-name-pattern="escaped symlinks on non-ledger artifacts degrade partially across default, process, and studio projections without leaking target content" tests/lib/cockpit/cockpit-process.spec.mjs` -> FAIL (`Error [GrammarError]: G18: symlink .../frame/GOAL.md -> ... leaves the case root` at `process.mjs::phaseArtifacts`)
- 后绿: 同一命令 -> pass (1/1); cockpit/brief-readiness/studio 套件 80/80 pass
- 变异: `pnpm backlog:prove-red BUG-382-process-and-studio-projections-400-on-escaped-artifact-symlinks`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -263,15 +237,13 @@ function phaseArtifacts(runDir, state, verdicts, pev, errors) {
     }
   })();
   const quick = state.run_type === 'quick_review';
-  const basisMd = artifactPresent(files, runDir, 'basis/BASIS.md', errors);
-  const basisJson = artifactPresent(files, runDir, 'basis/basis.json', errors);
   return {
-    intake: [{ id: 'frame', present: artifactPresent(files, runDir, 'frame/GOAL.md', errors) }],
+    intake: [{ id: 'frame', present: files.exists(path.join(runDir, 'frame/GOAL.md')) }],
     framed: [],
-    basis: [{ id: 'basis', present: basisMd && basisJson }],
+    basis: [{ id: 'basis', present: files.exists(path.join(runDir, 'basis/BASIS.md')) && files.exists(path.join(runDir, 'basis/basis.json')) }],
     simulated: [
-      { id: 'scenario', present: artifactPresent(files, runDir, 'scenarios/SCENARIOS.md', errors) },
-      { id: 'assessment', present: artifactPresent(files, runDir, 'assessment/ASSESSMENT.md', errors) },
+      { id: 'scenario', present: files.exists(path.join(runDir, 'scenarios/SCENARIOS.md')) },
+      { id: 'assessment', present: files.exists(path.join(runDir, 'assessment/ASSESSMENT.md')) },
     ],
     reviewed: [
       { id: 'panel', present: verdicts.length > 0, na: quick },
```

## 修复关联

- 修复 change：`cockpit-projection-symlink-degradation`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/cockpit/studio.mjs`、`packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/lib/brief-readiness.mjs`
- 回归测试：`tests/lib/cockpit/cockpit-process.spec.mjs`
- 关联开放卡：`_backlog/bugs/BUG-351-projection-400-on-escaped-ledger-symlink.md`
- 删掉了哪份事实副本或调用者义务：在 `projection.mjs`/`process.mjs`/`studio.mjs`/`brief-readiness.mjs` 全量收口 `isArtifactReadError` 局部降级边界，消除非账本产物逃逸 symlink 导致三类投影 400 崩溃。
