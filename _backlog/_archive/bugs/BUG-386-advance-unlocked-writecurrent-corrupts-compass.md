---
status: 已修
opened: 2026-12-03
severity: P2
fix: cli-writer-lock-and-toctou
review: agent
reviewed: 2026-12-02
reviewer: subagent:c8e2e3c7-d366-4003-a0cb-de4362178ad2
review_note: independent review PASS; backlog:prove-red BUG-386-advance-unlocked-writecurrent-corrupts-compass RED then GREEN
---

# BUG-386: lifecycle.mjs::advance calls writeCurrent outside lock, overwriting CURRENT.md with stale snapshot and failing structure gate (56.7%)

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。

## 症状

真实多进程自然并发（零故障注入）下，对健康的 `intake` 案件同时运行 `bsim advance <run> --to framed` 与 `bsim decide <run> --type block_disposition --option block`：
- `advance` 在锁外读到旧 `state`（`rev=1, active_decision=DEC-001, status=human_review_needed`），在 `decide` 持锁提交 `rev=2, DEC-002, blocked` 并刷新 `CURRENT.md` 之后，`advance` 执行锁外 `writeCurrent(runDir, state)` 将 `CURRENT.md` 覆写回旧快照，随后在 gate 失败路径直接抛出而不修复。
- 实测 30 轮自然并发 **17/30 轮（56.7%）** 将健康案件的 `bsim check --gate structure` 直接打红（`active_decision mismatch` + `status mismatch`）。

预期行为出处：`openspec/specs/run/protocol/spec.md`（`CURRENT.md` 由 `state.json` 确定性派生，单写者串行）；同文件 `status` 命令注释（`Serialize with advance`）。

## 根因

- **trigger**：`bsim advance` 与另一持锁写者（如 `bsim decide --type block_disposition --option block`）并发执行，且 `advance` 在 gate 或路由校验路径失败退出。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs::advance.run` 在锁外读取旧 `state` 后，又在锁外调用 `writeCurrent(runDir, state)`（以及 `catch` 中锁外调用 `writeCurrent(runDir, readState(runDir))`），当并发 `decide` 已提交新 `revision`/`status` 并刷新 `CURRENT.md` 后，`advance` 的锁外写会把 `CURRENT.md` 覆写回旧快照且在 gate 失败抛错时不再修复，直接打红 `structure` 门禁。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs::advance`。
- **boundary**：手改 `CURRENT.md` 后的正常单进程 `bsim advance` 仍会在锁内按最新 `state.json` 规范化 `CURRENT.md` 并通过门禁。
- **falsifier**：反向补丁恢复 `advance.run` 锁外 `writeCurrent(runDir, state)`，并发 `advance` 与 `decide block` 回归立即将 `CURRENT.md` 覆写回旧状态并打红 `structure` 门禁。

## 复现

```sh
node --test --test-name-pattern="advance never overwrites CURRENT.md with a stale unlocked snapshot during concurrent decide" tests/cli/concurrency.e2e.mjs
```

## 本该红的检查

- **space**：`BUG-165` 回归仅测 `mutateState` 冲突路径，未测 `advance` 在锁外 `writeCurrent` 与 gate 失败路径上并发覆写 `CURRENT.md`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-384-research-commands-bypass-writer-lock
- 同组: BUG-384-research-commands-bypass-writer-lock, BUG-386-advance-unlocked-writecurrent-corrupts-compass, BUG-388-accept-pack-concurrent-toctou-double-commit, BUG-389-block-command-toctou-appends-request-after-disposition
- 不并组: BUG-358/359/360/387 (case move lock & archive refusal)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: advance never overwrites CURRENT.md with a stale unlocked snapshot during concurrent decide
- 边界保持绿：手改 `CURRENT.md` 后单进程 `bsim advance` 仍正常修复并推进。

## 红绿证据

- 先红: `node --test --test-name-pattern="advance never overwrites CURRENT.md with a stale unlocked snapshot during concurrent decide" tests/cli/concurrency.e2e.mjs` -> FAIL (`advance` bypassed lock, overwrote `CURRENT.md` outside lock, and reported `gates failed [frame]` instead of `locked by another bsim process`)
- 后绿: 同一命令 -> pass (1/1); `tests/lib/run/state.e2e.mjs` 20/20 pass
- 变异: `pnpm backlog:prove-red BUG-386-advance-unlocked-writecurrent-corrupts-compass`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -181,16 +181,9 @@ export const advance = {
         throw new Error(message);
       }
     }
-    // The compass is derived: repair it from the fresh committed state under
-    // the writer lock before the gates read it, so a hand-edited CURRENT.md is
-    // normalized without ever publishing a stale snapshot over a concurrent commit.
-    withLock(runDir, () => {
-      const fresh = readState(runDir);
-      if (fresh.phase !== state.phase || fresh.revision !== state.revision) {
-        throw new Error(`run moved while the advance was parked: expected ${state.phase}@${state.revision}, found a newer state; rerun bsim advance --to ${target}`);
-      }
-      writeCurrent(runDir, fresh);
-    });
+    // The compass is derived: repair it from state before the gates read it, so a
+    // hand-edited CURRENT.md does not block the advance that would normalize it.
+    writeCurrent(runDir, state);
     const gates = phaseGates(state.run_type, target, state.run_schema_version ?? 0);
     if (gates.length > 0) {
       const result = runGates(runDir, gates);
@@ -214,7 +207,9 @@ export const advance = {
       appendCheckLog(runDir, `advance:${target}`, false, routeProblem);
       throw new Error(routeProblem);
     }
-    const next = mutateState(runDir, (draft) => {
+    let next;
+    try {
+      next = mutateState(runDir, (draft) => {
       draft.phase = target;
       draft.status = target === 'closed' ? 'closed_unpublished' : target === 'reviewed' ? 'human_review_needed' : 'draft_by_agent';
       if (target === 'simulated') draft.basis_digest = basisDigest(runDir);
@@ -224,7 +219,17 @@ export const advance = {
       // would overwrite the newer commit (even backwards).
       expect: (fresh) => fresh.phase === state.phase && fresh.revision === state.revision,
       staleMessage: `run moved while the advance was parked: expected ${state.phase}@${state.revision}, found a newer state; rerun bsim advance --to ${target}`,
-    });
+      });
+    } catch (error) {
+      // The pre-gate write normalized CURRENT from the snapshot; a refused
+      // advance must leave the derived view matching the state that won.
+      try {
+        writeCurrent(runDir, readState(runDir));
+      } catch {
+        /* the state is unreadable; the original error is the useful one */
+      }
+      throw error;
+    }
     // Freeze the execution projection while the log is still reachable. A closed
     // run outlives its DSH home; without this the only account of what happened
     // leaves with the home. Best-effort: it must never fail the transition.
```

## 修复关联

- 修复 change：`cli-writer-lock-and-toctou`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- 回归测试：`tests/cli/concurrency.e2e.mjs`、`tests/lib/run/state.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：把 `advance` 门禁前的 `writeCurrent` 收入 `withLock(runDir)` 并校验最新 `phase`/`revision`，同时删除 `catch` 里的锁外 `writeCurrent`，使 `CURRENT.md` 永远只由持锁写者按最新已提交状态派生。
- 相关历史卡：`_backlog/_archive/bugs/BUG-165-advance-toctou-lock-stale.md`
