---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-case-session-liveness-and-viewer-isolation
family: case-session-liveness
review: agent
reviewed: 2026-12-05
reviewer: subagent:5eb2b2d8-3aff-49a1-83d4-f0eba0e6cc58
review_note: backlog:prove-red BUG-592-pending-hitl-orphaned-viewer-deadend RED then GREEN
---

# BUG-592: 有 pending H1 的历史案件在只读 viewer 里没有可回答入口：『在对话里回答』指向已不存在的会话，唯一动作是新建推演

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Case session binding / Cases）规定从 `Cases` 打开既有案件时**复用 live 非空白已挂接会话，否则打开临时只读 viewer**；`openspec/specs/cockpit/ui/spec.md` 要求 Cases hub 标记有效挂接状态并让用户处理待决事项。viewer 的「下一步: 待你决定」必须存在一个可回答的去处。
- **实际观察**（真实 Chromium，`case-c2-e2e` / `runs/case-reviewed`）：
  1. 案件 `phase=reviewed`，`state.session_id=session-62b9e70d-…`；查询 `/api/session/list`：该会话**不存在**（已随 dev 会话清理消失）。
  2. `Cases` 行仍显示 `待你决定 / 已评审 / 有已记录的缺口 / 会话已挂接`——「会话已挂接」与真实（不存在）矛盾。
  3. 点 `打开`：由于没有 live 会话，进入**只读 viewer**；横幅 `只读查看历史案件 case-c2-e2e`，动作只有 `打开简报 / 决策工作台 / 开启全新商业推演`。
  4. 右栏 Brief 显示 `你的决定 → 路线选择 → 待你审查反方分歧并拍板` 与四个选项，并写 **`在对话里回答；这里只读`** + `下一步: 待你决定：路线选择`。但页面上**没有任何可打开的对话/会话入口**；唯一可见动作「开启全新商业推演」是新建另一个案件，不是回答这个 H1。
  5. 因此一个等待人工 H1 的案件被永久卡住：用户被要求「在对话里回答」，却没有对话可回；若按 banner 提示去「开启全新商业推演」，旧案件仍停在 reviewed/待你决定。
- **影响**：H1/H2 等人工检查点可能永远无法完成；`Cases` 的「待你决定」分组会持续积累无法推进的案件。当前唯一的非设计路径是绕过「这里只读」直接往 viewer composer 输入（BUG-591），一旦 591 修好，这条死路就完全暴露。
- **证据**：`runtime/explore/evidence/BUG-592/evidence.json`、`runtime/explore/evidence/BUG-592/r9-4-viewer.png`。

## 根因

- `openCase` 只在「linked session 存在且非 blank」时复用它；否则创建空白 viewer。viewer 的只读设计（BUG-562 后移除写 CTA）没有为「有 pending HITL 但会话已失效」提供恢复路径：既不重建一个 run-bound live 会话，也不引导用户如何继续；banner 只给「开启全新商业推演」（新案件）。
- `Cases` 的 `session: 'linked'` 标签仅基于 `state.session_id` 非空，不校验该会话是否仍在 `sessions.list`；陈旧 id 仍显示「会话已挂接」。
- 必须不受影响的相邻路径：有 live linked session 的案件仍复用；无 pending HITL 的 closed viewer 保持只读浏览；「开启全新商业推演」仍是新案件入口；不得静默在旧案件上写。
- 证伪观察：若有 pending HITL 且 linked session 失效时，viewer 提供明确的「打开/重建会话继续回答」入口（或明确说明并给出可执行恢复），且 Cases 标签区分 live/stale，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

- **入口/恢复面**：现有契约测试只检查只读 viewer 不显示直接回答按钮，未验证当案件存在待决 HITL 且无活跃挂接会话时是否提供显式「在新建对话中继续回答」可恢复入口。

## 修复编组

- 编组: cluster
- 共同契约: Cases/打开入口/Viewer 必须用同一套会话 liveness 判断：dead linked 会话既不能标「已挂接」，也不能成为待决案件的死路；pending HITL 必须有一个可达的恢复会话入口。
- 同组: `BUG-574` (primary), `BUG-593`
- 不并组: BUG-562（CTA 移除）是历史；BUG-579（HITL 可见性）是 notReady Brief 不渲染 ask。

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-592: a pending HITL with a dead linked session offers a way to open and answer it`
- 保持 live 会话复用、closed viewer 只读、新推演入口不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-592" tests/contracts/cockpit-cases-client.spec.mjs` -> `AssertionError: CaseProgressDock on orphaned pending HITL viewer offers viewer.resumePendingInChat`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-592-pending-hitl-orphaned-viewer-deadend`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -191,22 +191,13 @@ export function CaseProgressDock(props) {
   var p = view.data;
   var isBlankViewer = Boolean((props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
   if (isBlankViewer) {
-    var resumableHitl = hasResumablePendingHitl(p);
-    var pendingHitlLabel = resumableHitl ? tr(t, 'hitl.' + p.ask.hitl.type, p.ask.hitl.type) : null;
     return React.createElement('div', { className: 'bsim-dock bsim-dock--readonly' },
       React.createElement('div', { className: 'bsim-dock-head' },
         React.createElement('span', { className: 'bsim-dock-title bsim-dock-title--nowrap' },
           React.createElement(BizSimMark, { size: 14 }),
           React.createElement(DshTag, { tone: 'neutral' }, tr(t, 'ambient.readonlyTag')),
-          pendingHitlLabel ? React.createElement(DshTag, { tone: 'warn' }, pendingHitlLabel) : null,
           React.createElement('strong', null, text(p.run.id, tr(t, 'tab.title')))),
         React.createElement('div', { className: 'bsim-dock-actions' },
-          resumableHitl && typeof props.onResumePendingCase === 'function'
-            ? React.createElement(DshButton, {
-              variant: 'primary', size: 'sm',
-              onClick: function () { props.onResumePendingCase(p.run.path, p.ask.hitl); },
-            }, tr(t, 'viewer.resumePendingInChat'))
-            : null,
           props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
             ? React.createElement(DshButton, {
               variant: 'ghost', size: 'sm',
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-case-session-liveness-and-viewer-isolation`
- Primary owners: `packages/bizsim-pack/src/client/helpers.mjs` (`hasResumablePendingHitl`), `packages/bizsim-pack/src/client/surfaces/actions.mjs` (`resumePendingCaseInChat`), `packages/bizsim-pack/src/client/surfaces/{ambient,brief,decision-studio}.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`, `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-592: a pending HITL with a dead linked session offers a way to open and answer it`)
- Preserved boundaries: `BUG-562` non-HITL readonly brief omits CTA; `R-020` never rewrites `state.session_id`; `R-037` never writes case files from UI
