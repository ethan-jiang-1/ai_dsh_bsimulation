---
status: 已修
opened: 2026-12-13
severity: P1
fix: derived-surfaces-refresh
family: derived-view-fidelity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer7
review_note: carried card; pnpm backlog:prove-red BUG-743 RED then GREEN
---

# BUG-743: 客户端 useStudio 与 useProcess 在会话从 no-run 绑定首个案件时丢弃首次指纹变更，决策台与过程页永久停留在 no-run

## 症状

当客户端 `DecisionView`（调用 `useStudio`）或 `ProcessTab`（调用 `useProcess`）在尚未创建/绑定任何案件的空白会话中挂载时：
1. 初始 `/bizsim/projection`、`/bizsim/projection?detail=studio` 与 `/bizsim/projection?detail=process` 均返回 `{ code: 'no-run', run: null }`；
2. 当用户在当前会话建案并绑定首个案件、`refreshProjection` 将主投影推进到 `case-alpha`（`phase: 'simulated'`）后，`useProjection` 正常更新为 `run_id: "case-alpha"`，但 `useStudio` 与 `useProcess` **既未重新请求 `detail=studio` / `detail=process`，其返回值也永久卡在 `{ code: 'no-run', run: null }`（`studioStillNoRun: true`, `procStillNoRun: true`）**。

违反 `openspec/specs/cockpit/ui/spec.md`（Decision Desk 与 Process 面板必须随会话绑定和进展实时更新）。

## 根因

`packages/bizsim-pack/src/client/contract/studio-store.ts` 的 `useStudio` 与 `packages/bizsim-pack/src/client/contract/store.ts` 的 `useProcess` 均在订阅 `onStoreData` 时，使用挂载时采样的 `let lastFp = projectionFingerprint(key)`（在 `no-run` 会话上为 `""`），并在回调中执行：
`if (!lastFp) { lastFp = nextFp; return }`。
该逻辑原本用于避免初始挂载已有缓存数据时重复拉取，却把“初始状态为空指纹（`no-run`）随后跃迁为首个活跃案件（`nextFp !== ''`）”的首次有效转换直接跳过，导致两个二级详情 hook 持续持有挂载时的 `no-run` 响应，直到再发生下一轮阶段推进或窗口焦点刷新。

- 边界（boundary）：挂载时主投影已经含有活跃案件指纹（`lastFp !== ''`）且未变化时，重复刷新同一指纹仍不得引发多余的 `detail=studio`/`detail=process` 请求。
- 证伪观察：`no-run` -> 首个活跃案件转换时，`useStudio` 与 `useProcess` 均发出新的 `detail=studio` 与 `detail=process` 请求并脱离 `no-run`。
- 已查 `openspec/rejected/`：无禁止在 `no-run -> active-case` 时拉取详情的约束。

## 复现

在 JSDOM + React 18 中同时挂载 `useProjection(sessionKey)`、`useStudio(sessionKey)` 与 `useProcess(sessionKey)`：
1. 初始 stub `fetch` 对所有查询返回 HTTP 200 `{ code: 'no-run', run: null }` -> 三者均为 `code: "no-run"`，共请求 3 次（含 `detail=studio` 与 `detail=process`）；
2. 将 stub `fetch` 切换为返回活跃案件 `case-alpha`（`phase: 'simulated'`），调用 `refreshProjection(sessionKey)` -> `useProjection` 变为 `run_id: "case-alpha"`，而全局请求列表仅增加主投影 1 次请求，未再请求 `detail=studio` / `detail=process`，`studioStillNoRun: true`、`procStillNoRun: true`。

## 本该红的检查

`tests/contracts/cockpit-studio.spec.ts` 与 `tests/contracts/cockpit-studio.spec.ts` 仅在案件已存在时挂载 `useStudio`/`useProcess` 并测试 `simulated -> reviewed` 的指纹变化，从未覆盖空白会话挂载后再绑定首个案件（`no-run -> active-case`）的状态流转。

## 修复编组

- 编组: cluster
- 共同契约: `run/protocol` 与 `cockpit/ui`：只读派生态必须在源变化的那一刻从权威事实重算（路由取账本最新行；详情取实时投影指纹），不得保留历史副本
- 同组: BUG-747-process-detail-marks-validated-skipped-on-superseded-finalize-route
- 落地顺序: 2/2

## 修好判据

- 永久回归: `tests/contracts/cockpit-studio.spec.ts` :: `useStudio and useProcess refetch when projection transitions from no-run to an active case`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project client -t "transitions from no-run" tests/contracts/cockpit-studio.spec.ts` -> FAIL `the first active case must refetch process`（首次绑定后被空指纹吞掉）
- 后绿: 同一命令 -> 1 passed（首个案件触发一次 detail 拉取；指纹不变时不重复拉取）
- 变异: `pnpm backlog:prove-red BUG-743-use-studio-and-use-process-stuck-on-no-run-after-case-bind`（反向补丁见下：恢复 `if (!lastFp) return`）

```diff
diff --git a/packages/bizsim-pack/src/client/contract/store.ts b/packages/bizsim-pack/src/client/contract/store.ts
index daa664f5..b73317a8 100644
--- a/packages/bizsim-pack/src/client/contract/store.ts
+++ b/packages/bizsim-pack/src/client/contract/store.ts
@@ -372,9 +372,7 @@ export function useProcess(cwd?: string | null): ProcessViewState {
       if (changedKey !== cwd) return
       const nextFp = projectionFingerprint(cwd)
       if (!nextFp) return
-      // An empty fingerprint means the session had no run yet. The first active
-      // case *is* a transition: fetch, or the detail stays on its mount-time
-      // `no-run` response until an unrelated phase change (BUG-743).
+      if (!lastFp) { lastFp = nextFp; return }
       if (nextFp !== lastFp) {
         lastFp = nextFp
         fetchProcess()
diff --git a/packages/bizsim-pack/src/client/contract/studio-store.ts b/packages/bizsim-pack/src/client/contract/studio-store.ts
index 6112733d..ecabb1bf 100644
--- a/packages/bizsim-pack/src/client/contract/studio-store.ts
+++ b/packages/bizsim-pack/src/client/contract/studio-store.ts
@@ -75,9 +75,7 @@ export function useStudio(key?: string | null): StudioViewState {
       if (changedKey !== key) return
       const nextFp = projectionFingerprint(key)
       if (!nextFp) return
-      // An empty fingerprint means the session had no run yet. The first active
-      // case *is* a transition: fetch, or the detail stays on its mount-time
-      // `no-run` response until an unrelated phase change (BUG-743).
+      if (!lastFp) { lastFp = nextFp; return }
       if (nextFp !== lastFp) {
         lastFp = nextFp
         fetchStudio()
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/contract/studio-store.ts`, `packages/bizsim-pack/src/client/contract/store.ts`
- 测试: `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`
- 契约: `openspec/specs/cockpit/ui/spec.md`
