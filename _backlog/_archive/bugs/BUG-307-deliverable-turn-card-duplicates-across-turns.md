---
status: 已修
opened: 2026-11-27
severity: P1
fix: deliverable-turn-card-dedup
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED -> GREEN; cockpit-client.spec.mjs 59/59 PASS
---

# BUG-307: 多回合对话中 DeliverableTurnCard 不会隐藏旧回合交付卡，旧新回合同时重复显示

## 症状

多回合对话在同一 bizsim 案件上连续产生交付/简报就绪状态时，只有最新回合应该展示 `<div class="bsim-turn-card">`（`已生成决策简报 · <run> ...`），旧回合的交付卡应当自动隐藏。实测同一 session 连发两轮回复后，Turn 1（`ALPHA-TURN-1`）与 Turn 2（`BETA-TURN-2`）同时各渲染一张 `.bsim-turn-card`（共 2 张）。

证据：
- 截图：`runtime/e2e/audit-r3/wave3b/04-multi-turn-deliverable-dedup.png`（Turn 1 与 Turn 2 底部均显示 `已生成决策简报 · case-stress` 卡片）
- 报告：`runtime/e2e/audit-r3/wave3b/report.json`（`C7.multi-turn-deliverable-card-latest-only-dedup`: `ok: false`, `cards1: 0, cards2: 2`）

## 根因

`packages/bizsim-pack/src/client/surfaces/ambient.mjs` 中的 `DeliverableTurnCard` 在**渲染阶段**就提前改写了模块级最新序号 `latestTurnBySession[sid]`，导致随后的 `useEffect` 广播条件永远为假，旧回合实例收不到更新通知：

1. Trigger：新回合（Turn 2，传入更高 `seq`）首次在 `conversation.chat.turnTail` 槽位挂载渲染。
2. Mechanism：`DeliverableTurnCard` 在 render 主体执行 `if (sid && seq > (latestTurnBySession[sid] || 0)) latestTurnBySession[sid] = seq;`，把 `latestTurnBySession[sid]` 设为新回合的 `seq`。提交后 `React.useEffect` 再次判断 `if (sid && seq > (latestTurnBySession[sid] || 0))`，由于 render 阶段已经写入了同一个 `seq`，比较恒为 `false`，因此 `turnListenersBySession[sid]` 中的旧回合监听回调（`setTick`）根本不会被调用。
3. Symptom：Turn 1 的 `DeliverableTurnCard` 实例没有重渲染，不会命中 `seq < (latestTurnBySession[sid] || 0)` 的 `return null` 分支，导致第 1 轮与第 2 轮同时渲染交付卡；如果继续发送第 3 轮，所有已就绪旧回合都会持续残留。
4. Boundary & falsification：`latestTurnBySession` 更新必须在通知监听者的同一段提交态检查之前（或基于 effect 内读取到的上一值与当前 `seq` 比较）才触发通知；相邻的 `CaseProgressDock` 与 `SessionHeaderChip` 各自只挂载一份全局/页头实例，不参与按 turn 去重，不得受影响。若 Turn 2 挂载时 `turnListenersBySession[sid]` 对 Turn 1 触发了 `setTick` 且 DOM 中 `.bsim-turn-card` 数量稳定为 `1`（仅在最新回合下方），则该假设被证伪。

## 复现

1. 用当前 pack 启动隔离 DSH Web，打开一个已达到 `ready`（或含 `FINAL.md`）的 bizsim 案件会话（例如 `case-stress`）。
2. 在对话输入框依次发送两条短消息等待模型回复完成（Turn 1 与 Turn 2）。
3. 观察聊天记录区域：Turn 1 与 Turn 2 的回复底部都会出现 `<div class="bsim-turn-card">`（`document.querySelectorAll('.bsim-turn-card').length === 2`）。

## 本该红的检查

`tests/` 下的静态/单元测试（`ambient` / client test）若只测“单次渲染一个旧 `seq` 与一个新 `seq`”或在手动同步渲染中未按 React render → commit (`useEffect`) 顺序挂载两个先后回合的 `DeliverableTurnCard` 实例，就不会复现“render 先写 `latestTurnBySession[sid]` 吞掉 effect 通知”的问题；现有 E2E 也缺少两轮真实对话后的 `.bsim-turn-card` 数量断言。

## 修复编组

- 编组: solo
- 共同契约: 单个 session 的 `conversation.chat.turnTail` 内最多只在最新已就绪回合渲染一张 `DeliverableTurnCard`
- 不并组: BUG-301..306: 各自属于会话复用、探针、右栏展开、preset 选单、窄栏排版或过程状态契约

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order
- 真机验证：在同一 bizsim 案件会话连续完成两轮真实对话后，`document.querySelectorAll('.bsim-turn-card').length === 1`，且仅位于最新一轮消息下方。

## 红绿证据

- 先红: `node --test tests/contracts/cockpit-client.spec.mjs` (`DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order` FAIL: `Turn 2 effect must invoke Turn 1 setTick subscriber to schedule hide re-render`)
- 后绿: `node --test tests/contracts/cockpit-client.spec.mjs` 59/59 PASS + `pnpm typecheck` PASS
- 变异: `pnpm backlog:prove-red BUG-307-deliverable-turn-card-duplicates-across-turns`

```diff
diff --git a/packages/bizsim-pack/src/client/client.js b/packages/bizsim-pack/src/client/client.js
index a8b89279..f3560e1f 100644
--- a/packages/bizsim-pack/src/client/client.js
+++ b/packages/bizsim-pack/src/client/client.js
@@ -4170,11 +4170,12 @@ function DeliverableTurnCard(props) {
   React.useEffect(function () {
     if (sid && seq > (latestTurnBySession[sid] || 0)) {
       latestTurnBySession[sid] = seq;
-      var listeners = (turnListenersBySession[sid] || []).slice();
+      var listeners = turnListenersBySession[sid] || [];
       listeners.forEach(function (fn) { fn(); });
     }
     return subscribeTurnUpdate(sid, function () { setTick(function (v) { return v + 1; }); });
   }, [sid, seq]);
+  if (sid && seq > (latestTurnBySession[sid] || 0)) latestTurnBySession[sid] = seq;
   if (!isBizSimView(view, props)) return null;
   if (sid && seq < (latestTurnBySession[sid] || 0)) return null;
   var p = view.data;
diff --git a/packages/bizsim-pack/src/client/surfaces/ambient.mjs b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index 89a7d6a4..7c092f09 100644
--- a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -236,11 +236,12 @@ export function DeliverableTurnCard(props) {
   React.useEffect(function () {
     if (sid && seq > (latestTurnBySession[sid] || 0)) {
       latestTurnBySession[sid] = seq;
-      var listeners = (turnListenersBySession[sid] || []).slice();
+      var listeners = turnListenersBySession[sid] || [];
       listeners.forEach(function (fn) { fn(); });
     }
     return subscribeTurnUpdate(sid, function () { setTick(function (v) { return v + 1; }); });
   }, [sid, seq]);
+  if (sid && seq > (latestTurnBySession[sid] || 0)) latestTurnBySession[sid] = seq;
   if (!isBizSimView(view, props)) return null;
   if (sid && seq < (latestTurnBySession[sid] || 0)) return null;
   var p = view.data;
```

## 修复关联

- [`packages/bizsim-pack/src/client/surfaces/ambient.mjs`](../../packages/bizsim-pack/src/client/surfaces/ambient.mjs) (`DeliverableTurnCard`, `latestTurnBySession`, `turnListenersBySession`)
- [`packages/bizsim-pack/src/client/registration.mjs`](../../packages/bizsim-pack/src/client/registration.mjs) (`conversation.chat.turnTail`)
- [`tests/contracts/cockpit-client.spec.mjs`](../../tests/contracts/cockpit-client.spec.mjs)
- 截图证据：`runtime/e2e/audit-r3/wave3b/04-multi-turn-deliverable-dedup.png`
