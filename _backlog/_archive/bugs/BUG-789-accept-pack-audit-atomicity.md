---
status: 已修
opened: 2026-12-14
severity: P2
fix: command-commit-integrity
family: command-commit-atomicity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-cci
review_note: backlog:prove-red BUG-789-accept-pack-audit-atomicity RED then GREEN
---

# BUG-789: BUG-789: accept-pack commits the pack acceptance, then fails its audit row

## 症状

`bsim accept-pack <case>` 在 `logs/checks.md` 不可写时退出 2，但 `state.json` 已经记录接受：

~~~text
"pack_accept": { "digest": "...", "version": "...", ... }
~~~

重试被 `case already accepted <pack> (<digest>); nothing to accept` 拒绝，于是这次接受永久没有 audit 行。

契约：`run/lifecycle::A case records its agent pack and migrates or accepts compat explicitly`
（接受是一次显式、可审计的 writer）+ `CHARTER.md §5`（每个失败留下 artifact）。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/compat.ts::acceptPack` 在 `withLock` 内先 `mutateState`
（state + CURRENT 一次提交），再 `appendCheckLog`（logs/checks.md）。第二次写在事务之外；
`pack_accept` 一旦提交，重试就被 `already accepted` 提前拒绝。owner 是 handler 的后置 append。

边界：正常 accept-pack 仍必须写 `pack_accept` 与恰好一行 `accept-pack PASS`；
同 pack 已接受的拒绝文本不变；schema 范围守卫（`outside this pack's supported range`）不变。

## 复现

1. 造一个 pack drift 的 case：`tests/lib/case/compat.e2e.ts` 的 `driftedRun()`（`mutateState` 改 `agent_pack.behaviorDigest`）。
2. `rm <case>/logs/checks.md && mkdir <case>/logs/checks.md`
3. `node packages/bizsim-pack/scripts/bsim/cli.mjs accept-pack <case>; echo exit=$?`
   → `exit=2`；`bsim: G19: cannot append logs/checks.md: it is a directory, not a regular file`；
   `grep -c pack_accept <case>/state.json` → 1（实测）。
4. 重跑 → `exit=2`，`case already accepted ...; nothing to accept`；checks.md 永远没有这一行（实测）。

## 本该红的检查

`tests/lib/case/compat.e2e.ts` 的成功用例断言 `accept-pack` 的 state 与 checks.md 行，
拒绝用例断言 already-accepted 与 schema 范围；没有在 `mutateState` 之后注入 audit 失败，
所以「接受已提交、行没有」从未被红过（缺 execution / commit-boundary 维度）。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界；它的修复先落，本组的新失败路径继承那条句子）

## 修好判据

- 永久回归: `tests/lib/case/compat.e2e.ts` :: `an accept-pack whose audit append fails leaves no pack_accept`
- 边界: 正常 accept-pack 的 state+一行 audit；already-accepted 拒绝；schema 范围守卫；`check --gate pack` 的 accepted note。

## 红绿证据

- 先红: `tests/lib/case/compat.e2e.ts :: an accept-pack whose audit append fails leaves no pack_accept` 在修复前失败于 `the acceptance did not commit`：`state.pack_accept` 已写（实测）。
- 后绿: 同一条用例通过：`pack_accept` 仍为空、revision 不变；13 个受影响 suite 197 cases 全绿。
- 变异: `pnpm backlog:prove-red BUG-789-accept-pack-audit-atomicity` → RED then GREEN（下方补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/compat.ts a/packages/bizsim-pack/scripts/bsim/commands/compat.ts
index 43add491..dc572d6a 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/compat.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/compat.ts
@@ -1,8 +1,8 @@
 import { requireDir, statusOf, validateFlags, type CliCommand } from '../args.ts'
 import { describeSchemaRange, isSupportedSchema } from '../../../src/lib/compat.ts'
-import { checkAppend } from '../../../src/lib/ledger.ts'
+import { appendCheckLog } from '../../../src/lib/ledger.ts'
 import { compareAgentPack, packIdentity } from '../../../src/lib/pack-id.ts'
-import { mutateStateWithAudit, nowIso, readState, withLock } from '../../../src/lib/state.ts'
+import { mutateState, nowIso, readState, withLock } from '../../../src/lib/state.ts'
 
 /**
  * Record an explicit acceptance of the running pack for one case. This is the
@@ -30,7 +30,7 @@ export const acceptPack = {
         throw new Error(`case already accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); nothing to accept`)
       }
       const at = nowIso()
-      const updated = mutateStateWithAudit(runDir, (draft) => {
+      const updated = mutateState(runDir, (draft) => {
         draft.pack_accept = {
           digest: current.digest,
           behavior_digest: current.behaviorDigest,
@@ -41,16 +41,13 @@ export const acceptPack = {
           previous_digest: state.pack_accept?.digest ?? state.agent_pack?.digest ?? null,
           previous_version: state.pack_accept?.version ?? state.agent_pack?.version ?? null,
         }
-      }, {
-        // The acceptance and the row that records it are one fact: a retry is
-        // refused as already accepted, so a lost row can never be added (BUG-789).
-        appends: [checkAppend(
-          runDir,
-          'accept-pack',
-          true,
-          `accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); previous ${state.agent_pack?.version ?? 'unpinned'}`,
-        )],
       })
+      appendCheckLog(
+        runDir,
+        'accept-pack',
+        true,
+        `accepted ${current.name}@${current.version} (${current.digest.slice(0, 12)}); previous ${state.agent_pack?.version ?? 'unpinned'}`,
+      )
       return updated
     })
     process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/compat.ts`（`acceptPack`）、`packages/bizsim-pack/src/lib/state.ts`（`mutateStateWithAudit`）、`tests/lib/case/compat.e2e.ts`。
