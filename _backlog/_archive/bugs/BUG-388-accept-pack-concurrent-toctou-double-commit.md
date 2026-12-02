---
status: 已修
opened: 2026-12-03
severity: P2
fix: cli-writer-lock-and-toctou
review: agent
reviewed: 2026-12-02
reviewer: subagent:c8e2e3c7-d366-4003-a0cb-de4362178ad2
review_note: independent review PASS; backlog:prove-red BUG-388-accept-pack-concurrent-toctou-double-commit RED then GREEN
---

# BUG-388: bsim accept-pack checks outside lock without expect guard, allowing concurrent runs to double-commit revision and log rows

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。

## 症状

对同 schema 但 `agent_pack.digest` 不同的案件同时运行 4 个 `bsim accept-pack <run>` 进程（零故障注入）：
- **4/4 进程全部 `exit 0`**（预期仅 1 个成功，其余因已接受拒绝）。
- `state.json.revision` 从 `0` 跳至 **`4`**（应为 `1`）。
- `logs/checks.md` 写入 **4 条重复 `accept-pack | PASS`** 日志行，且 `previous_digest` 均基于锁外旧快照。

预期行为出处：`openspec/specs/run/protocol/spec.md`（单原子写者）；`openspec/specs/run/lifecycle/spec.md` §A case records its agent pack and migrates or accepts compat explicitly。

## 根因

- **trigger**：多个进程并发执行 `bsim accept-pack <run>`。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/compat.mjs::acceptPack.run` 在锁外执行 `readState` 与 `compareAgentPack`，随后无 `expect` 守卫调用 `mutateState` 并在锁外 `appendCheckLog`；所有并发进程都在第一次提交前通过了锁外检查，依次写入 `state.json` 和 `logs/checks.md`，导致重复提交、revision 多次递增及重复日志行。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/compat.mjs::acceptPack`。
- **boundary**：串行执行 `bsim accept-pack` 在首次接受成功、二次重复接受拒绝（`already accepted`）的既有行为保持不变。
- **falsifier**：反向补丁撤回 `acceptPack.run` 中的 `withLock(runDir, ...)`，并发 `accept-pack` 回归立即出现多个 exit 0 与 `revision > 1` 变红。

## 复现

```sh
node --test --test-name-pattern="concurrent accept-pack commits exactly once and rejects duplicates" tests/cli/concurrency.e2e.mjs
```

## 本该红的检查

- **space**：`BUG-165` 仅覆盖 `advance`/`publish` 并发守卫，未覆盖 `accept-pack`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-384-research-commands-bypass-writer-lock
- 同组: BUG-384-research-commands-bypass-writer-lock, BUG-386-advance-unlocked-writecurrent-corrupts-compass, BUG-388-accept-pack-concurrent-toctou-double-commit, BUG-389-block-command-toctou-appends-request-after-disposition
- 不并组: BUG-358/359/360/387 (case move lock & archive refusal)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: concurrent accept-pack commits exactly once and rejects duplicates
- 边界保持绿：单进程 `bsim accept-pack` 首次接受与二次拒绝回归保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="concurrent accept-pack commits exactly once and rejects duplicates" tests/cli/concurrency.e2e.mjs` -> FAIL (`AssertionError: expected exactly 1 accept-pack commit, got 4 !== 1`)
- 后绿: 同一命令 -> pass (1/1); `tests/lib/gates/agent-pack.e2e.mjs` 4/4 pass
- 变异: `pnpm backlog:prove-red BUG-388-accept-pack-concurrent-toctou-double-commit`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/compat.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/compat.mjs
@@ -2,7 +2,7 @@ import { requireDir, statusOf, validateFlags } from '../args.mjs';
 import { describeSchemaRange, isSupportedSchema } from '../../../src/lib/compat.mjs';
 import { appendCheckLog } from '../../../src/lib/ledger.mjs';
 import { compareAgentPack, packIdentity } from '../../../src/lib/pack-id.mjs';
-import { mutateState, nowIso, readState, withLock } from '../../../src/lib/state.mjs';
+import { mutateState, nowIso, readState } from '../../../src/lib/state.mjs';
 
 /**
  * Record an explicit acceptance of the running pack for one case. This is the
@@ -16,36 +16,33 @@ export const acceptPack = {
   run({ positional, flags }) {
     validateFlags(flags, acceptPack.flags);
     const runDir = requireDir(positional[1]);
+    const state = readState(runDir);
+    if (!isSupportedSchema(state.run_schema_version)) {
+      throw new Error(`case schema v${state.run_schema_version} is outside this pack's supported range ${describeSchemaRange()}`);
+    }
     const current = packIdentity();
-    const next = withLock(runDir, () => {
-      const state = readState(runDir);
-      if (!isSupportedSchema(state.run_schema_version)) {
-        throw new Error(`case schema v${state.run_schema_version} is outside this pack's supported range ${describeSchemaRange()}`);
-      }
-      const comparison = compareAgentPack(state.agent_pack, current, state.pack_accept);
-      if (comparison.status === 'match') {
-        throw new Error(`case already matches ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`);
-      }
-      if (comparison.status === 'accepted') {
-        throw new Error(`case already accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`);
-      }
-      const at = nowIso();
-      const updated = mutateState(runDir, (draft) => {
-        draft.pack_accept = {
-          digest: current.digest,
-          behavior_digest: current.behaviorDigest,
-          assets_digest: current.assetsDigest,
-          version: current.version,
-          schema: state.run_schema_version ?? null,
-          at,
-          previous_digest: state.pack_accept?.digest ?? state.agent_pack?.digest ?? null,
-          previous_version: state.pack_accept?.version ?? state.agent_pack?.version ?? null,
-        };
-      });
-      appendCheckLog(runDir, 'accept-pack', true,
-        `accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); previous ${state.agent_pack?.version ?? 'unpinned'}`);
-      return updated;
+    const comparison = compareAgentPack(state.agent_pack, current, state.pack_accept);
+    if (comparison.status === 'match') {
+      throw new Error(`case already matches ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`);
+    }
+    if (comparison.status === 'accepted') {
+      throw new Error(`case already accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`);
+    }
+    const at = nowIso();
+    const next = mutateState(runDir, (draft) => {
+      draft.pack_accept = {
+        digest: current.digest,
+        behavior_digest: current.behaviorDigest,
+        assets_digest: current.assetsDigest,
+        version: current.version,
+        schema: state.run_schema_version ?? null,
+        at,
+        previous_digest: state.pack_accept?.digest ?? state.agent_pack?.digest ?? null,
+        previous_version: state.pack_accept?.version ?? state.agent_pack?.version ?? null,
+      };
     });
+    appendCheckLog(runDir, 'accept-pack', true,
+      `accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); previous ${state.agent_pack?.version ?? 'unpinned'}`);
     process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`);
     return 0;
   },
```

## 修复关联

- 修复 change：`cli-writer-lock-and-toctou`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/compat.mjs`
- 回归测试：`tests/cli/concurrency.e2e.mjs`、`tests/lib/gates/agent-pack.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：把 `accept-pack` 的读取、兼容性比较、状态提交与日志追加收口到同一个 `withLock(runDir, ...)` 临界区，消除锁外 TOCTOU 重复提交。
