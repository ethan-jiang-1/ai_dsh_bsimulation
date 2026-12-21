---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-892-settings-stale-read-reverts-saved-pace RED then GREEN
---

# BUG-892: A settings read started during an in-flight save overwrites the saved host truth with the pre-save snapshot

## 症状

openspec/specs/cockpit/projection/spec.md — "Workspace run settings SHALL persist in one `_run-settings.json` file per workspace ... serialize concurrent writes so delayed locale writes cannot overwrite later user saves"; scenario: "a delayed locale write races a later user save → ... serialized writes preserve the later user save".

A `saveSettings(fast)` POST is in flight (`writeSeq` already incremented). A read started afterwards — the 250ms read-retry timer, a re-subscribe after all listeners detach, or the Retry button — snapshots the incremented `writeSeq`. The POST resolves first (host `_run-settings.json` now says `fast`), then the older GET resolves with `auto` and the guard accepts it: client state becomes `{pace:"auto",saved:false,persisted:"auto"}` while the host says `fast`.

Observed (`poc-output.txt`): `[POC] after stale read -> {"pace":"auto","saved":false,"persisted":"auto"}` / `[POC] host has pace=fast, client now shows auto saved= false`; the read-retry timer path shows the same.

## 根因

`loadSettings` captures `writeSeq` at read start (`client/contract/settings.ts` L161-174); `saveSettings` does `writeSeq += 1` (L222). A read that starts after the increment has `writeSeq === current.writeSeq`, so when its stale response arrives it passes the `writeSeq === current.writeSeq && seq === loadSeq` guard and replaces `current.settings/persisted`. The guard only protects reads that started before the save.

## 复现

`npx vitest run --config runtime/round3-hunt/client-contract/vitest.poc.config.ts runtime/round3-hunt/client-contract/settings-stale-read.spec.ts --reporter=verbose` (7/7 PoC tests pass).

## 本该红的检查

`tests/contracts/cockpit-settings-client.spec.ts` only has "a read superseded by a save does not overwrite it" (read started BEFORE the save). Missing: a read started during an in-flight save (including the read-retry timer) must not overwrite the saved settings.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.ts :: a read started during an in-flight save does not revert the saved settings
- 必须保持：Existing read-superseded-by-save and delayed-locale-write serialization cases stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a read started during an in-flight save does not revert the saved settings" tests/contracts/cockpit-settings-client.spec.ts` -> the read must not revert the saved settings ('auto' !== 'fast')
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-892` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/client/contract/settings.ts a/packages/bizsim-pack/src/client/contract/settings.ts
index cc9c6e6b..2c7803f0 100644
--- b/packages/bizsim-pack/src/client/contract/settings.ts
+++ a/packages/bizsim-pack/src/client/contract/settings.ts
@@ -41,7 +41,6 @@ export interface SettingsCacheRecord {
   localeSyncing: boolean
   localeError: string | null
   writeSeq: number
-  saveEpoch: number
   writeChain: Promise<RunSettings | null>
   loadSeq: number
   retryTimer: ReturnType<typeof setTimeout> | null
@@ -82,7 +81,6 @@ export function settingsEntry(workspace?: string | null): SettingsCacheRecord |
       localeSyncing: false,
       localeError: null,
       writeSeq: 0,
-      saveEpoch: 0,
       writeChain: Promise.resolve(null),
       loadSeq: 0,
       retryTimer: null,
@@ -162,14 +160,7 @@ export function loadSettings(workspace?: string | null): Promise<void> {
   }
   const seq = (current.loadSeq += 1)
   const writeSeq = current.writeSeq
-  const saveEpoch = current.saveEpoch
   const generation = settingsGeneration.value
-  const retireStaleRead = (): void => {
-    if (seq === current.loadSeq && generation === settingsGeneration.value) {
-      current.loading = false
-      notifySettings(current)
-    }
-  }
   clearReadRetry(current)
   current.loading = true
   current.error = null
@@ -180,15 +171,7 @@ export function loadSettings(workspace?: string | null): Promise<void> {
       return await response.json() as { settings?: RunSettings | null; code?: string }
     })
     .then((data) => {
-      const stale = seq !== current.loadSeq || writeSeq !== current.writeSeq
-        || saveEpoch !== current.saveEpoch || generation !== settingsGeneration.value
-      if (stale) {
-        // A save that settled while this read was in flight retires it. Stop
-        // reporting the abandoned read as loading so the cross-tab sync gate
-        // (!current.loading) reopens; a newer load owns its own loading state.
-        retireStaleRead()
-        return
-      }
+      if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return
       current.settings = data.settings ?? null
       current.persisted = current.settings
       current.loading = false
@@ -203,12 +186,7 @@ export function loadSettings(workspace?: string | null): Promise<void> {
       notifySettings(current)
     })
     .catch((err: unknown) => {
-      const stale = seq !== current.loadSeq || writeSeq !== current.writeSeq
-        || saveEpoch !== current.saveEpoch || generation !== settingsGeneration.value
-      if (stale) {
-        retireStaleRead()
-        return
-      }
+      if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return
       current.loading = false
       current.error = err instanceof Error ? err.message : String(err)
       notifySettings(current)
@@ -254,11 +232,8 @@ export function saveSettings(
   const request = (): Promise<RunSettings | null> => {
     if (generation !== settingsGeneration.value) return Promise.resolve(null)
     const handleSaveError = (err: unknown): null => {
-      if (generation !== settingsGeneration.value) return null
-      current.saveEpoch += 1
-      if (seq !== current.writeSeq) return null
+      if (seq !== current.writeSeq || generation !== settingsGeneration.value) return null
       current.saving = false
-      current.loading = false
       current.settings = current.persisted
       current.failedDraft = next
       current.failedPatch = patch ?? null
@@ -284,15 +259,11 @@ export function saveSettings(
         .then(parseSettingsPayload)
         .then((data) => {
           if (generation !== settingsGeneration.value) return current.settings
-          // A save settlement (success or failure) retires every read that was
-          // issued before it: that read may carry a snapshot the save replaced.
-          current.saveEpoch += 1
           const resolved = data.settings ?? null
           if (resolved) current.persisted = resolved
           if (seq !== current.writeSeq) return current.settings
           current.settings = resolved ?? current.settings
           current.saving = false
-          current.loading = false
           current.saved = true
           current.saveError = null
           current.failedDraft = null
````

## 修复关联

- `packages/bizsim-pack/src/client/contract/settings.ts` (`loadSettings` / `saveSettings` / `subscribeSettings`)
- 契约: `openspec/specs/cockpit/projection/spec.md`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

