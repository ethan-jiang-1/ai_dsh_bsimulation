---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-cockpit-and-client-truth
family: round6-client-state-sync
review: agent
reviewed: 2026-12-22
reviewer: subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
review_note: pnpm backlog:prove-red BUG-1038-locale-retry-overwrites-concurrent-settings: RED->GREEN; approved by subagent:2b9608b4-751b-49b3-91cb-8636fc29aac1
---

# BUG-1038: `syncSettingsLocale` retry drops `patch` and overwrites concurrent `pace` saves

## 症状

当界面语言同步 `syncSettingsLocale` 首次 POST 失败并触发自动重试时，重试请求会跳过 GET-merge，直接用本地陈旧的 `current.persisted` 全量覆盖服务端 `_run-settings.json`，导致其它标签页或并发操作刚保存的 `pace`（如 `'slow'`）被静默回滚为 `'auto'`。

违反 `openspec/specs/cockpit/projection/spec.md` 中 "serialize concurrent writes so delayed locale writes cannot overwrite later user saves"。

## 根因

`syncSettingsLocale`（`packages/bizsim-pack/src/client/contract/settings.ts`）把 `localePatch` 写成 `current.localeRetryCount === 0 ? { locale: next.locale } : null`。首次尝试带 `patch: { locale }` 会走 `saveSettings` 的 GET-merge 路径；但一旦失败进入重试（`localeRetryCount >= 1`），`localePatch` 变为 `null`，`saveSettings` 直接全量 POST 陈旧的 `current.persisted`，抹掉期间的远端变更。

Boundary: 首次同步与重试都必须仅合并 `{ locale }`（保留远端 `pace`/`evidence`/`output` 及对应 `*_text`）；当无远端文件时回退逻辑保持正常。

## 复现

动态复现脚本（`pnpm exec tsx`，mock `fetch` 模拟服务端 `_run-settings.json`）：

1. 订阅 `/ws-race`，远端初始 `{ pace: 'auto', locale: 'zh' }`。
2. 调用 `syncSettingsLocale('/ws-race', 'en')`，使第一次 POST 返回 HTTP `500`。
3. 在重试定时器触发前（~500ms 内），模拟另一标签页将远端 `pace` 改为 `'slow'`。
4. 等待重试完成并检查远端状态与 POST 请求体。

**Observed**:
- `remoteAfterRetry: 'auto'`, `remoteLocale: 'en'`
- 第二次 POST 发送全量旧快照 `{"v":1,"pace":"auto","pace_text":"","evidence":"auto","evidence_text":"","output":"auto","output_text":"","locale":"en","updatedAt":null}`，覆盖了 `'slow'`。

**Expected**:
- `remoteAfterRetry: 'slow'`, `remoteLocale: 'en'`（重试仍以 `patch: { locale: 'en' }` 先 GET 再合并）。

## 本该红的检查

**缺失检查面：执行/竞态断言**。`BUG-892` 覆盖的是 `loadSettings` 陈旧读覆盖 `saveSettings`，未覆盖 `syncSettingsLocale` 重试路径与并发远端修改竞态。

## 修复编组

- 编组: cluster
- 共同契约: 客户端缓存、设置同步与选项解析必须保持最新权威态，不得用陈旧快照覆盖并发写入、在终态失败或退订后继续泄露/展示旧状态，或破坏合法选项下标。
- 同组: BUG-1038, BUG-1039, BUG-1040, BUG-1045
- 不并组: BUG-892（仅覆盖 `loadSettings` 陈旧读，已归档）

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.ts` :: `syncSettingsLocale retry preserves concurrent remote pace updates`

## 红绿证据

fix commit: `477abd70` (base `953f22d7`, change `round6-cockpit-and-client-truth`)

- 先红: `pnpm exec vitest run tests/contracts/cockpit-settings-client.spec.ts -t "syncSettingsLocale retry preserves concurrent remote pace updates"` -> fail before `477abd70` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/contracts/cockpit-settings-client.spec.ts -t "syncSettingsLocale retry preserves concurrent remote pace updates"` -> pass at `477abd70`
- 变异: `pnpm backlog:prove-red BUG-1038-locale-retry-overwrites-concurrent-settings` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/settings.ts a/packages/bizsim-pack/src/client/contract/settings.ts
index ad22dcb6..cc9c6e6b 100644
--- b/packages/bizsim-pack/src/client/contract/settings.ts
+++ a/packages/bizsim-pack/src/client/contract/settings.ts
@@ -465,7 +465,7 @@ export function syncSettingsLocale(workspace: string | null | undefined, locale:
   }
   current.localeSyncing = true
   const syncGeneration = settingsGeneration.value
-  const localePatch: Partial<RunSettings> = { locale: next.locale }
+  const localePatch: Partial<RunSettings> | null = current.localeRetryCount === 0 ? { locale: next.locale } : null
   void saveSettings(workspace, next, localePatch).then((saved) => {
     if (syncGeneration !== settingsGeneration.value) return
     current.localeSyncing = false
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/settings.ts` (`syncSettingsLocale`, `saveSettings`)
- `openspec/specs/cockpit/projection/spec.md`
