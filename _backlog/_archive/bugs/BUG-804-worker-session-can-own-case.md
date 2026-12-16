---
status: 已修
opened: 2026-12-16
severity: P1
fix: session-case-binding-and-ownership
family: session-case-binding
review: agent
reviewed: 2026-12-16
reviewer: subagent:ff09b97c-13fa-4647-9e0b-a72afe93e922
review_note: backlog:prove-red RED -> GREEN (a non-Lead named session cannot become a case owner through enter or the auto-link)
---

# BUG-804: 非 Lead 会话（analyst）可被 session/enter 绑定并成为案件 owner：案件永久无法通过 trace 门禁且被锁死

## 症状

`POST /bizsim/session/enter {mode:"bind"}` 不检查调用者的 preset。把一个 **analyst** 会话绑定到未认领的案件后，
下一事件触发 host 自动链接，`state.session_id` 被写成这个 worker 会话：

```text
$ RPC session/create { agentPreset: "analyst" }        → session-840f67ef-…
$ POST /bizsim/session/enter {sessionId, run:<case>, mode:"bind"} → 200
$ RPC session/prompt "只回复 ok"                        → turn 结束（触发 session-link）
$ node -e 'require("<case>/state.json").session_id'
session-840f67ef-…            # owner 是一个 analyst 会话
```

后果是**三重锁死**：

1. `bsim check <run> --gate trace` 要求 `summary.agentPreset === 'lead'`，而该案件的 owner 日志是 `analyst`
   → trace 门禁永久 FAIL（发布被阻断），且该日志的 agentPreset 不会变；
2. 新的 Lead 会话 bind 会被 400 拒绝（owner 排他，见 BUG-799），案件无法再被正常会话接手；
3. worker 会话本身没有 typed tools（可见性按 preset 隐藏），写入也被角色围栏限制在
   “assigned case lane”之外（实测 analyst 写案件外文件被拒）——它既不能干活，也不能把 owner 交出去。

## 根因

owner 写入（`packages/bizsim-pack/src/lib/trace.ts::attachSession`）与 host 自动链接
（`packages/bizsim-pack/src/host/session-link.ts`）都只检查会话 id 形状（`session-*`）与 cwd，
**不检查 `resolveCallerPreset`**。`enterSession`（`src/host/workspace.ts`）也不检查 preset。
而产品的其它地方都以 Lead preset 为前提：typed tools 可见性、case anchor、trace 门禁。
于是 owner 资格判定（“谁能拥有案件”）与 owner 使用判定（“谁能写案件”）用了两套前提。

边界（必须不受影响）：正常 Lead 会话认领不变；subagent 子会话（裸 UUID）继续跳过；
view 会话继续不能拥有（BUG-802）；显式 takeover（BUG-799 的修复路径）只允许 Lead。

## 复现

```sh
pnpm -s exec tsx runtime/e2e/probes/campaign-worker-owner.ts
# 现网输出：enter(bind, analyst) 200 … / {"owner":"session-840f67ef-…","isWorkerSession":true}
node packages/bizsim-pack/scripts/bsim/cli.mjs check <case> --gate trace
# 现网（实测 2026-12-16）：
# FAIL trace
#   - session preset analyst, expected lead
#   - lead tool face missing: ask_user_question
#   - lead tool face missing: present
#   - lead tool face missing: analyst / critic / panelist / validator
```

## 本该红的检查

- `tests/lib/host/host-session-link.spec.ts` 只覆盖“裸 UUID 子会话跳过”，未覆盖“`session-*` 的非 Lead preset”；
- `tests/lib/evidence/trace.spec.ts` 断言 trace 门禁要求 lead，但没有把“owner 写入必须同时保证 lead”作为契约测；
- owner 资格（view/worker/lead）分散在三个 writer 里，没有一张统一矩阵。

## 修复编组

- 编组: cluster (`session-case-binding-and-ownership`)
- 共同契约: 案件 owner 资格是单一判定：只有 Lead preset、非 view、非 subagent 的活动会话可以成为 owner；`attachSession`、`session-link`、`enterSession` 共用判定。
- 同组: BUG-793、BUG-794、BUG-799、BUG-802、BUG-803
- 不并组: BUG-801（view 写入围栏，已闭环）

## 修好判据

- 永久回归: `tests/lib/host/host-session-link.spec.ts` :: a non-Lead named session cannot become a case owner through enter or the auto-link
- 必须保持绿色：Lead 认领、裸 UUID 跳过、view 拒绝、trace 门禁的 lead 断言、takeover 路径。

## 红绿证据

### 问题定位

- 根因：`enterSession`（`bind`）、`installSessionLink` 与 `attachSession` 均未检查调用会话的 `agentPreset` 与 `origin`，非 Lead（例如 `analyst`）或子会话可直接认领案件成为 owner。
- 修复：`packages/bizsim-pack/src/host/workspace.ts` 导出 `ownershipRefusalReason` 并在 `enterSession` / `enterDormantSession`、`packages/bizsim-pack/src/host/session-link.ts` 拒绝非 Lead 与 `subagent`；同时 `packages/bizsim-pack/src/lib/trace.ts` 的 `attachSession` 对会话日志的 `origin === 'subagent'` 与 `agentPreset !== 'lead'` 做硬拒绝。

### 验证

````sh
npx vitest run tests/lib/host/host-session-link.spec.ts -t "a non-Lead named session cannot become a case owner through enter or the auto-link"
````

- 先红: `npx vitest run tests/lib/host/host-session-link.spec.ts -t "a non-Lead named session cannot become a case owner through enter or the auto-link"`（非 Lead 会话可认领案件，FAIL）
- 后绿: 恢复修复后同命令 PASS（`host-session-link.spec.ts` 14/14 全绿）
- 变异: `pnpm backlog:prove-red BUG-804-worker-session-can-own-case`（撤销 `enterSession`/`installSessionLink`/`attachSession` 的非 Lead 拒绝逻辑，确认 RED → GREEN）

### 最小逆向补丁

````diff
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -909,10 +909,6 @@ export async function enterSession(
   if (!isRecord(agent)) {
     return enterDormantSession(ctx, sessionId, run, mode, takeover, candidates, activeSessions)
   }
-  if (mode === 'bind') {
-    const ineligible = ownershipRefusalReason(ctx, agent)
-    if (ineligible) return { error: ineligible }
-  }
   const sessionRec = isRecord(agent.session) ? agent.session : null
   const headerRec = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
   const workspace = headerRec?.cwd ?? null
diff --git b/packages/bizsim-pack/src/host/session-link.ts a/packages/bizsim-pack/src/host/session-link.ts
--- b/packages/bizsim-pack/src/host/session-link.ts
+++ a/packages/bizsim-pack/src/host/session-link.ts
@@ -123,6 +123,5 @@ export function installSessionLink(ctx: HostSessionLinkContext): () => void {
         const cur = statLogFile(prev.logPath)
         if (cur && cur.mtimeMs === prev.mtimeMs && cur.ctimeMs === prev.ctimeMs && cur.size === prev.size) return
       }
-      if (ownershipRefusalReason(ctx, session, undefined, { readLog: false }) !== null) return
       const owner = sessionOwnerOf(candidateDir)
       const refusalKey = `${sessionId}\u0000${candidateDir}`
diff --git b/packages/bizsim-pack/src/lib/trace.ts a/packages/bizsim-pack/src/lib/trace.ts
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -181,11 +181,6 @@ export function attachSession(runDir: string, sessionId: string, options: Attach
     } catch (error) {
       throw new Error(`cannot read ${lookup.log}: ${errorMessageOf(error)}`)
     }
-    if (origin === 'subagent' || (agentPreset !== null && agentPreset !== 'lead')) {
-      throw new Error(
-        `refusing to link non-Lead session ${sessionId} (preset=${agentPreset ?? 'unknown'}, origin=${origin ?? 'none'})`,
-      )
-    }
     const { runPath, workspace, runKey: canonicalRun, workspaceKey: canonicalWorkspace } = workspaceKeysOf(runDir)
     if (!cwd) {
       throw new Error(`session ${sessionId} has no session.cwd; cannot prove it belongs to ${runPath}`)
````

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts`（`attachSession`）·
`packages/bizsim-pack/src/host/session-link.ts`（自动链接）·
`packages/bizsim-pack/src/host/workspace.ts`（`enterSession`/`validateEnterTarget`）·
`packages/bizsim-pack/src/host/typed-tools.ts`（`resolveCallerPreset`，可复用的判定）·
`packages/bizsim-pack/src/lib/gates/trace.ts`（preset 断言）·
`tests/lib/host/host-session-link.spec.ts`。
