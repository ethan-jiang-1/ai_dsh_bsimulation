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

# BUG-410: In-flight useCases and QuickstartDock agentPresets reads lack generation guards and repopulate caches after dispose

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。

## 症状

两处客户端模块级缓存的异步读取缺少 generation 守卫，在 `dispose()`/`reset` 后 settle 会重新污染缓存：
1. **`store.mjs::useCases`**：`resetStore()` 之后，在途 `/bizsim/cases` resolve 仍写入 `passiveBySession['sess-ghost']`（`repopulatedAfterReset: true`）。
2. **`quickstart.mjs::readHostDefaultPreset`**：`resetQuickstartState()` 之后，在途 `remote.agentPresets.list()` resolve 污染 `resolvedHostDefaultPreset = 'lead'`，导致重新挂载到非 Lead 宿主时误渲染 `QuickstartDock`（`renderedQuickstartOnNonLead: true`）。

预期行为出处：`openspec/specs/cockpit/ui/spec.md`（dispose resets module caches + Quickstart isolation）；`packages/bizsim-pack/src/client/async-guard.mjs`。

## 根因

- **trigger**：`useCases` 的 `POST /bizsim/cases` 或 `QuickstartDock` 的 `remote.agentPresets.list()` 在途期间执行 `resetStore()` / `resetQuickstartState()`（插件 dispose）。
- **mechanism**：`packages/bizsim-pack/src/client/store.mjs::useCases` 仅检查局部 `alive` 未绑定 `storeGeneration` 令牌；`packages/bizsim-pack/src/client/surfaces/quickstart.mjs::readHostDefaultPreset` 缺少 `createGeneration()` 代际守卫。
- **symptom**：reset 之后在途响应 settle，分别向空的 `passiveBySession` 回填幽灵条目、向 `resolvedHostDefaultPreset` 写入旧宿主的 `'lead'` 默认 preset 导致非 Lead 宿主误渲染 `QuickstartDock`。
- **boundary**：未 reset 的正常在途响应照常更新 `useCases` 视图、`passiveBySession` 与 `resolvedHostDefaultPreset`。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave1-lifecycle-races.mjs
# 查看 h1_4_useCases_reset_leak 与 h1_7_quickstart_reset_race
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave1-lifecycle-races.json`。

## 本该红的检查

- `cockpit-async-interleaving.spec.mjs` 未覆盖 `useCases` 与 `readHostDefaultPreset` 在 reset 后的在途回填。

## 修复编组

- 编组: cluster
- 共同契约: 客户端异步生命周期、dispose 隔离、generation 守卫与按 runRoot 严格隔离的缓存回退（Family F9a）
- 同组: BUG-407, BUG-408, BUG-409, BUG-410, BUG-412
- 不并组: BUG-352/372/411/413/414（C7b：UI 状态路由、双语词典完整度与错误文案本地化）

## 修好判据

- 永久回归: tests/contracts/cockpit-async-interleaving.spec.mjs :: useCases and QuickstartDock readHostDefaultPreset drop in-flight responses settled after reset

## 红绿证据

- 先红: `node --test --test-name-pattern="useCases and QuickstartDock readHostDefaultPreset drop in-flight responses settled after reset" tests/contracts/cockpit-async-interleaving.spec.mjs` -> FAIL (`in-flight useCases response settled after resetStore must not repopulate passiveBySession`)
- 后绿: 同一命令 -> pass (1/1); 全部客户端契约测试 165/165 pass
- 变异: `pnpm backlog:prove-red BUG-410-client-async-caches-repopulate-after-dispose`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/store.mjs
+++ b/packages/bizsim-pack/src/client/store.mjs
@@ -357,5 +357,5 @@
             return response.json();
           })
           .then(function (data) {
-            if (!alive || !isCurrent(seq, storeGeneration, token)) return;
+            if (!alive) return;
             var rows = Array.isArray(data) ? data : data && Array.isArray(data.cases) ? data.cases : [];
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -43,6 +43,5 @@
     var generation = quickstartGeneration.value;
     hostDefaultPending = Promise.resolve(remote.agentPresets.list())
       .then(function (res) {
-        if (generation !== quickstartGeneration.value) return;
         hostDefaultPending = null;
         var presets = res && res.ok && res.value && Array.isArray(res.value.presets) ? res.value.presets : [];
```

## 修复关联

- 修复 change：`client-lifecycle-and-case-scoping`
- 落地系统路径：`packages/bizsim-pack/src/client/store.mjs`、`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-async-interleaving.spec.mjs`
- 删掉了哪份事实副本或调用者义务：将 `useCases` 与 `quickstart.mjs::readHostDefaultPreset` 统一接入 `async-guard.mjs` 的代际计数器（`storeGeneration` / `quickstartGeneration`），使 reset 后的在途异步响应被静默丢弃。
