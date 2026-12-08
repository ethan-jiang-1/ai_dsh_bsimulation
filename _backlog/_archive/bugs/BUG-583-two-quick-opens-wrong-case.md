---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-case-session-liveness-and-viewer-isolation
family: case-session-liveness
review: agent
reviewed: 2026-12-05
reviewer: subagent:5eb2b2d8-3aff-49a1-83d4-f0eba0e6cc58
review_note: backlog:prove-red BUG-583-two-quick-opens-wrong-case RED then GREEN
---

# BUG-583: 连续快速打开两个案件时 last-call-wins：最后点击 B 却被先点击的 A 覆盖，静默落到错误案件

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Cases hub）要求打开案件是用户可预期、只作用于所点案件的动作；`docs/architecture/cockpit.md`（Case session binding）要求 viewer 的创建/绑定不互相干扰。
- **实际观察**（真实 Chromium，Playwright 注入 2.5s 的 `POST /bizsim/session/enter` 延迟以模拟慢宿主）：
  1. 在 `案件` 列表点 `case-rich` 的 `打开`，250ms 后再点 `case-whatif` 的 `打开`。
  2. 最终屏幕停在 **`case-rich`**（`只读查看历史案件 case-rich` + 右栏 `决策评审 · case-rich`），即**先点**的案件；最后一次点击的 `case-whatif` 被覆盖。
  3. 两个 viewer 会话都被创建/绑定；`session/enter` 调用顺序为 case-rich(view) → case-whatif(bind) → case-rich 最后激活。其它卡片的 `打开` 在开启中仍可点，`openSelected` 没有 open token/取消。
  4. 用户会读到错误案件的决策简报/HITL 语境，且无任何提示。
- **证据**：`runtime/explore/sa-cases/09-race-two-cases.mjs`、`runtime/explore/sa-cases/09-race-two-cases.png`。


## 根因

- `surfaces/cases.mjs` 的 `openSelected` 只有 `busy` 状态，没有每次打开的 generation/AbortController；`surfaces/actions.mjs` 的 `openCase`/`activateCaseSession` 在各自的异步链结束后无条件 `uiWorkspace.openSession`，先发起的慢链会覆盖后发起的快链。
- 必须不受影响的相邻路径：单次打开仍复用 live linked session / 打开只读 viewer；错误路径仍显示 `打开失败: HTTP …`；当前案件标记与 host currentRun 一致。
- 证伪观察：若第二次点击被禁用/排队，或 stale 的激活被丢弃（最终显示最后点击的案件），则本卡不成立。


## 复现

1. 打开隔离 dev GUI → `案件`。
2. 在 `page.route('**/bizsim/session/enter')` 中只对第一个含 `case-rich` 的请求延迟 2500ms。
3. 点 `case-rich` 的 `打开`，250ms 后点 `case-whatif` 的 `打开`，等 6s。
4. 最终 banner/右栏为 case-rich（先点者），而最后点击是 case-whatif。


## 本该红的检查

- **并发/竞态面**：没有测试对「两次打开交错完成」做断言；所有 open 测试都是单次串行。`probes/e2e/journey.mjs` 也不模拟慢 enter。
- 这是「异步动作无 generation、后发被先发覆盖」的缺口。


## 修复编组

- 编组: cluster
- 共同契约: Case session binding、viewer retirement/isolation、composer read-only guard 与 live/stale session liveness 共用统一契约；open generation 守卫保证并发打开案件时仅最新目标激活并绑定会话。
- 同组: `BUG-574` (primary)
- 不并组: BUG-563（历史多标签退场）不同：本卡是并发打开竞态。

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-583: a stale case open cannot activate over the latest one`
- 单次打开、live reuse、错误提示保持；开启期间其它卡片 `打开` 禁用。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-583" tests/contracts/cockpit-cases-client.spec.mjs` -> `actual: ['sess-2', 'sess-1'], expected: ['sess-2']`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-583-two-quick-opens-wrong-case`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -426,7 +426,6 @@ export function openCase(ctx, workspaceId, runPath, options) {
       var linkedId = liveLinkedSessionId(sessions, listed, options);
       if (linkedId) {
         return Promise.resolve().then(function () {
-          if (myGen !== openGeneration) return { superseded: true };
           return activateCaseSession(ctx, linkedId, runPath, options);
         });
       }
@@ -447,7 +446,6 @@ export function openCase(ctx, workspaceId, runPath, options) {
           return sessions.create(request);
         })
         .then(function (sessionId) {
-          if (myGen !== openGeneration) return null;
           // Point the session at its run before opening, so the host resolves
           // the projection from the working directory rather than guessing
           // among runs. A case owned by another session opens in view mode:
@@ -478,7 +476,6 @@ export function openCase(ctx, workspaceId, runPath, options) {
           });
         })
         .then(function (sessionId) {
-          if (!sessionId || myGen !== openGeneration) return { superseded: true };
           return activateCaseSession(ctx, sessionId, runPath, options);
         });
     }
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-case-session-liveness-and-viewer-isolation`
- Primary owners: `packages/bizsim-pack/src/client/surfaces/actions.mjs` (`openGeneration` in `openCase`), `packages/bizsim-pack/src/client/surfaces/cases.mjs` (`disableOpen` while `opening.id !== null`), `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-583: a stale case open cannot activate over the latest one`)
