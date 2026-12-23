---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:437a3ca9-025b-4f4e-9e04-47a522547a94
review_note: pnpm backlog:prove-red BUG-1105-settings-locale-sync-wipes-unsaved-draft -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
---

# BUG-1105: syncSettingsLocale rebuilds from current.persisted and wipes unsaved user settings draft

## 症状

When a user has unsaved edits in `current.settings` (`pace: "slow"`, `evidence: "internal_data"`, `output: "board_memo"`) and locale sync fires, `syncSettingsLocale` immediately overwrites `current.settings` back to `current.persisted` and posts the stale persisted values.

## 根因

`packages/bizsim-pack/src/client/contract/settings.ts` (`syncSettingsLocale`, `saveSettings`) constructs `next` from `current.persisted` instead of `current.settings` (or patching only `locale`) and synchronously overwrites `current.settings = next`. Boundary: background locale persistence still writes `{ locale: want }` without losing unsaved drafts.

## 复现

Load `{ pace: "auto", locale: "zh" }`, call `updateSettings` with `pace: "slow", evidence: "internal_data", output: "board_memo"`, then `syncSettingsLocale("/test/ws", "en")`:
- `{ beforeLocale: "slow", afterLocaleSync: "auto", afterLocaleSettled: "auto", postPace: "auto" }`.

## 本该红的检查

`cockpit-settings-client.spec.ts` 未覆盖存在未保存草稿时触发 `syncSettingsLocale` 的场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `preserves unsaved user settings draft when syncSettingsLocale persists locale`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "preserves unsaved user settings draft when syncSettingsLocale persists locale" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1105-settings-locale-sync-wipes-unsaved-draft` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/settings.ts a/packages/bizsim-pack/src/client/contract/settings.ts
index 978fe9c0..ad22dcb6 100644
--- b/packages/bizsim-pack/src/client/contract/settings.ts
+++ a/packages/bizsim-pack/src/client/contract/settings.ts
@@ -233,7 +233,6 @@ export function saveSettings(
   workspace: string | null | undefined,
   next: RunSettings | null,
   patch?: Partial<RunSettings> | null,
-  options?: { readonly preserveDraft?: boolean | undefined },
 ): Promise<RunSettings | null> {
   const current = settingsEntry(workspace)
   if (!current) return Promise.resolve(null)
@@ -291,16 +290,10 @@ export function saveSettings(
           const resolved = data.settings ?? null
           if (resolved) current.persisted = resolved
           if (seq !== current.writeSeq) return current.settings
-          if (options?.preserveDraft && patch && current.settings) {
-            const merged = settingsForSave({ ...current.settings, ...patch }, resolved ?? current.persisted)
-            current.settings = merged
-            current.saved = JSON.stringify(merged) === JSON.stringify(resolved)
-          } else {
-            current.settings = resolved ?? current.settings
-            current.saved = true
-          }
+          current.settings = resolved ?? current.settings
           current.saving = false
           current.loading = false
+          current.saved = true
           current.saveError = null
           current.failedDraft = null
           current.failedPatch = null
@@ -473,8 +466,7 @@ export function syncSettingsLocale(workspace: string | null | undefined, locale:
   current.localeSyncing = true
   const syncGeneration = settingsGeneration.value
   const localePatch: Partial<RunSettings> = { locale: next.locale }
-  const optimistic = settingsForSave({ ...(current.settings ?? current.persisted), locale: next.locale }, current.persisted)
-  void saveSettings(workspace, optimistic, localePatch, { preserveDraft: true }).then((saved) => {
+  void saveSettings(workspace, next, localePatch).then((saved) => {
     if (syncGeneration !== settingsGeneration.value) return
     current.localeSyncing = false
     if (current.listeners.length === 0 || !current.localeWanted) return
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/settings.ts` (`syncSettingsLocale`, `saveSettings`)
- 来源：Round 7 Hunter #4。
