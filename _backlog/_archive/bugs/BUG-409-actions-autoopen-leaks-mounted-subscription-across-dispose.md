---
status: 已修
opened: 2026-12-03
severity: P2
fix: client-lifecycle-and-case-scoping
review: agent
reviewed: 2026-12-03
reviewer: subagent:33c1bce9-3ab2-4889-860e-2110fd0f2c06
review_note: C7a client-lifecycle-and-case-scoping verified on ab6f9b33: 165/165 client tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-409: triggerAutoOpenWhenMounted leaks sidebarRight.mounted subscription on mismatch and fires openTab after dispose/resetStore

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。

## 症状

`packages/bizsim-pack/src/client/surfaces/actions.mjs` 的 `triggerAutoOpenWhenMounted` 注册 `sidebarRight.mounted.subscribe(...)` 后，在 `!isMountedForSession()` 失配时不清理，也未挂入 `onStoreReset`/dispose。`resetStore()` 之后监听器仍残留（`listenersAfterResetStore: 1`），后续匹配时在 dispose 后仍调用 `sidebarRight.openTab('bizsim-cockpit', ...)`（`leakedAcrossDispose: true`）。

预期行为出处：`openspec/specs/cockpit/ui/spec.md`（Client plugin cleans up on dispose）；`CHARTER.md` §11。

## 根因

- **trigger**：`openCase` 触发 `triggerAutoOpenWhenMounted(sidebarRight, sessionId)` 时 `sidebarRight.mounted` 尚未切到 `sessionId`，随后发生插件 `dispose()` / `resetStore()` 或同一 `sidebarRight` 上开启新会话。
- **mechanism**：`packages/bizsim-pack/src/client/surfaces/actions.mjs::triggerAutoOpenWhenMounted` 创建的 `mounted.subscribe` 取消函数与退避定时器未登记到 `onStoreReset` 清理表，也未在同 `sidebarRight` 被新会话覆盖时释放旧监听。
- **symptom**：`resetStore()` 后 `sidebarRight.mounted` 订阅仍残留（`listenersAfterResetStore: 1`），后续匹配 `sessionId` 时在 dispose 之后仍调用 `sidebarRight.openTab(...)`。
- **boundary**：未 dispose 且未切换目标会话时，挂起中的订阅在 `sidebarRight.mounted` 切到 `sessionId` 后仍正常执行一次性自动打开并立即退订。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave1-lifecycle-races.mjs
# 查看 h1_3_autoopen_listener_leak: listenersAfterResetStore=1, leakedAcrossDispose=true
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave1-lifecycle-races.json`。

## 本该红的检查

- 插件 `dispose()` 测试未覆盖挂起中的 `triggerAutoOpenWhenMounted` 订阅清理。

## 修复编组

- 编组: cluster
- 共同契约: 客户端异步生命周期、dispose 隔离、generation 守卫与按 runRoot 严格隔离的缓存回退（Family F9a）
- 同组: BUG-407, BUG-408, BUG-409, BUG-410, BUG-412
- 不并组: BUG-352/372/411/413/414（C7b：UI 状态路由、双语词典完整度与错误文案本地化）

## 修好判据

- 永久回归: tests/contracts/cockpit-async-interleaving.spec.mjs :: openCase pending sidebarRight.mounted auto-open cleans up on resetStore and does not leak across dispose

## 红绿证据

- 先红: `node --test --test-name-pattern="openCase pending sidebarRight.mounted auto-open cleans up on resetStore and does not leak across dispose" tests/contracts/cockpit-async-interleaving.spec.mjs` -> FAIL (`resetStore must unsubscribe pending sidebarRight.mounted listener: 1 !== 0`)
- 后绿: 同一命令 -> pass (1/1); 全部客户端契约测试 165/165 pass
- 变异: `pnpm backlog:prove-red BUG-409-actions-autoopen-leaks-mounted-subscription-across-dispose`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -9,4 +9,3 @@
 onStoreReset(function () {
   viewSessions = {};
-  activeAutoOpenCleanups.splice(0).forEach(function (fn) { fn(); });
 });
```

## 修复关联

- 修复 change：`client-lifecycle-and-case-scoping`
- 落地系统路径：`packages/bizsim-pack/src/client/surfaces/actions.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-async-interleaving.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`triggerAutoOpenWhenMounted` 将活跃订阅与定时器的 `cleanup` 登记至 `onStoreReset` 清理表及同 `sidebarRight` 覆盖表，确保插件 `dispose()`/`resetStore()` 与快速切案均零残留。
