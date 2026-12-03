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

# BUG-408: subscribeSettings notifies unsubscribed listeners on settled loadSettings, overwriting switched workspace and leaking across resetSettings

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。

## 症状

`packages/bizsim-pack/src/client/settings.mjs` 的 `subscribeSettings` 在 `loadSettings(workspace).then(() => listener(settingsSnapshot(current)))` 回调前未校验订阅仍活跃或 `settingsGeneration` 未变更：
1. 从慢响应 `/ws/A`（`pace: "slow"`）切换到快响应 `/ws/B`（`pace: "fast"`），`/ws/B` 先显示后迟到的 `/ws/A` 仍回调已退订监听器并将界面覆写为 `slow`（`wsAOverwroteWsB: true`）。
2. `unsub()` + `resetSettings()` 后，在途 `loadSettings` settle 仍唤醒已退订监听器（`callsAfterUnsubAndReset: 1`）。

预期行为出处：`openspec/specs/cockpit/ui/spec.md`（reset module-level settings caches on fiber dispose）；`packages/bizsim-pack/src/client/settings.mjs`。

## 根因

- **trigger**：调用 `subscribeSettings(workspace, listener)` 后，在途 `loadSettings(workspace)` 尚未 settle 时执行退订（如切换工作区 `/ws/A -> /ws/B`）或 `resetSettings()`。
- **mechanism**：`packages/bizsim-pack/src/client/settings.mjs::subscribeSettings` 的 `loadSettings(workspace).then(() => listener(settingsSnapshot(current)))` 回调未检查订阅仍活跃（`active` + 仍在 `current.listeners` 中）以及 `settingsGeneration` 未变更，无条件唤醒已退订监听器。
- **symptom**：迟到的 `/ws/A` 响应覆写已切换到的 `/ws/B` 设置视图；`unsub()` + `resetSettings()` 后仍触发 1 次过期回调。
- **boundary**：未退订且未 reset 的活跃订阅仍正常收到最新 settings 快照。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave1-lifecycle-races.mjs
# 查看 h1_2_settings_unsubscribed_race: wsAOverwroteWsB=true, callsAfterUnsubAndReset=1
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave1-lifecycle-races.json`。

## 本该红的检查

- 异步交错单测未覆盖 `subscribeSettings` 在 workspace 切换与 `resetSettings()` 后的回调隔离。

## 修复编组

- 编组: cluster
- 共同契约: 客户端异步生命周期、dispose 隔离、generation 守卫与按 runRoot 严格隔离的缓存回退（Family F9a）
- 同组: BUG-407, BUG-408, BUG-409, BUG-410, BUG-412
- 不并组: BUG-352/372/411/413/414（C7b：UI 状态路由、双语词典完整度与错误文案本地化）

## 修好判据

- 永久回归: tests/contracts/cockpit-async-interleaving.spec.mjs :: subscribeSettings suppresses late loadSettings callbacks after unsubscribe or resetSettings

## 红绿证据

- 先红: `node --test --test-name-pattern="subscribeSettings suppresses late loadSettings callbacks after unsubscribe or resetSettings" tests/contracts/cockpit-async-interleaving.spec.mjs` -> FAIL (`unsubscribed /ws/A listener must not fire after settle: 2 !== 1`)
- 后绿: 同一命令 -> pass (1/1); 全部客户端契约测试 165/165 pass
- 变异: `pnpm backlog:prove-red BUG-408-settings-subscribe-notifies-after-unsubscribe-and-reset`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/settings.mjs
+++ b/packages/bizsim-pack/src/client/settings.mjs
@@ -207,7 +207,4 @@
       if (!current.started || (current.error && !current.loading)) {
         current.started = true;
-        loadSettings(workspace).then(function () {
-          if (!active || generation !== settingsGeneration.value || current.listeners.indexOf(listener) < 0) return;
-          listener(settingsSnapshot(current));
-        });
+        loadSettings(workspace).then(function () { listener(settingsSnapshot(current)); });
       } else {
```

## 修复关联

- 修复 change：`client-lifecycle-and-case-scoping`
- 落地系统路径：`packages/bizsim-pack/src/client/settings.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-async-interleaving.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`subscribeSettings` 在 `loadSettings().then` 回调前统一检查 `active`、`settingsGeneration` 与监听器仍在列表内，并对重试定时器与 `syncSettingsLocale` 补充代际守卫。
