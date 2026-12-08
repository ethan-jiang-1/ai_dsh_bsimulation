---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-case-session-liveness-and-viewer-isolation
family: case-session-liveness
review: agent
reviewed: 2026-12-05
reviewer: subagent:5eb2b2d8-3aff-49a1-83d4-f0eba0e6cc58
review_note: backlog:prove-red BUG-593-cases-session-linked-tag-stale RED then GREEN
---

# BUG-593: Cases 的『会话已挂接』不校验会话存活：dead linked session 仍标已挂接，点开却只能进只读 viewer

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Cases hub）要求 Cases 只标记**有效**的挂接/当前状态并如实归属会话；`docs/architecture/cockpit.md`（Cases）规定打开案件时复用 live 非空白 linked 会话，否则打开只读 viewer。
- **实际观察**（真实 Chromium，`case-c2-e2e` / `runs/case-reviewed`）：
  1. `state.session_id = session-62b9e70d-…`；`/api/session/list` **不包含**该会话（已随 dev 会话清理消失）。
  2. `POST /bizsim/cases` 仍返回 `session:"linked"`、`sessionId:"session-62b9e70d-…"`；Cases 行显示 **`会话已挂接`**。
  3. 点 `打开`：没有 live 会话可复用 → 进入只读 viewer；`在对话里回答；这里只读` 指向的对话并不存在（由此产生 BUG-592 的死路）。
  4. 也就是说，「会话已挂接」只是在复述一个非空 id，而不是「这个会话现在可打开」；用户会以为自己的对话还在，实际点开只能浏览。
- **影响**：Cases 是管理者的收件箱；一个已失效的挂接状态会让用户反复点开、找不到对话，并把待决案件误判为可继续。
- **证据**：`runtime/explore/evidence/BUG-593/evidence.json`、`runtime/explore/evidence/BUG-592/r9-4-viewer.png`。

## 根因

- `POST /bizsim/cases` 的 `session: 'linked'` 与 `sessionId` 直接从 `state.session_id` 透传，没有与当前 DSH 会话列表取交集；客户端 `cases.mjs` 也只渲染这个字段，没有 liveness 校验。
- `openCase` 自己会检查 live（`liveLinkedSessionId` 需要 session 在快照里且非 blank/archived），所以「打开」会退化为 viewer——**标签与打开行为使用了两套不同的 liveness 判断**，UI 显示比实际更乐观。
- 必须不受影响的相邻路径：真正 live 的 linked 会话仍显示 `会话已挂接` 并可复用；未挂接（sessionId 为空）仍显示 `会话未挂接`；closed 案件的只读浏览不变；不得把 dead session 误判为 live 而尝试打开。
- 证伪观察：若 dead linked session 的 Cases 行显示 `会话已失效/未挂接`（或提供重绑入口），且 live 的仍显示已挂接，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

- **状态真值/UI 一致性面**：现有 `cockpit-cases-client.spec.mjs` 的 stale case 测试只测了 `CaseDetailPane` fallback 预览，未验证 `CaseCard` 标签是否结合 DSH `sessions.list` / `archivedSessionIds` 把死链 `sessionId` 标为失效而非「会话已挂接」。

## 修复编组

- 编组: cluster
- 共同契约: Cases/打开入口必须用同一套会话 liveness 判断：dead linked 会话既不能标「已挂接」，也不能成为待决案件的死路。
- 同组: `BUG-574` (primary), `BUG-592`
- 不并组: BUG-562/579 属不同面板渲染。

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-593: a dead linked session is not labelled linked in Cases`
- 保持 live linked 显示已挂接并可复用、未挂接显示未挂接。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-593" tests/contracts/cockpit-cases-client.spec.mjs` -> `expected /cases\.sessionStale/` (showed `cases.linked`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-593-cases-session-linked-tag-stale`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -68,11 +68,6 @@ export function CaseCard(props) {
           React.createElement('span', null, phase),
           React.createElement('time', { className: 'bsim-time', dateTime: text(row.updatedAt, ''), title: text(row.updatedAt, '') }, updated),
           React.createElement(Tag, { tone: 'neutral' }, caseReadiness(t, row.ready)),
-          (function () {
-            var liveness = props.sessionLiveness || (row.session === 'linked' ? 'live' : 'unlinked');
-            var tagTone = liveness === 'live' ? 'success' : 'warn';
-            var tagKey = liveness === 'live' ? 'cases.linked' : (liveness === 'stale' ? 'cases.sessionStale' : 'cases.unlinked');
-            return React.createElement(Tag, { tone: tagTone }, tr(t, tagKey));
-          })())),
+          React.createElement(Tag, { tone: row.session === 'linked' ? 'success' : 'warn' }, tr(t, row.session === 'linked' ? 'cases.linked' : 'cases.unlinked')))),
       React.createElement(DshButton, {
         type: 'button',
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-case-session-liveness-and-viewer-isolation`
- Primary owners: `packages/bizsim-pack/src/client/cases.mjs` (`isLinkedSessionLive`, `sessionLivenessOf`), `packages/bizsim-pack/src/client/surfaces/{cases,actions}.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`, `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-593: a dead linked session is not labelled linked in Cases`)
