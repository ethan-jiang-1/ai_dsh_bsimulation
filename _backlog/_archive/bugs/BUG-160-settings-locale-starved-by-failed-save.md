---
status: 已修
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
review: agent
reviewed: 2026-11-18
reviewer: subagent:287448af-256b-4f00-9f79-ab33073ca2e3
review_note: backlog:prove-red BUG-160-settings-locale-starved-by-failed-save RED then GREEN (its own named regression, minimal hunk patch)
---

# BUG-160: a failed in-flight save starves the pending locale handoff

## 症状

用户把界面切到 `en`，同时一个 `fast` pace 保存还在飞行；保存随后 500。
900ms 后：`posts=1`、`localePosts=0`、`localeWanted='en'`、`localeError=null`、
`saving=false`。en 从未写入，也没有 `settings.entryLocaleLost`/重试；H0 继续用
zh。一次失败的保存把待处理的 locale handoff 饿死。

## 根因

[settings.mjs](../../packages/bizsim-pack/src/client/settings.mjs) 的
`useRunSettings` effect 依赖 `[workspace, locale, view.settings, view.loading]`；
`syncSettingsLocale` 在 `current.saving` 时直接 return（不 arm locale retry），
而失败的保存只改 `saveError`（不是 effect 依赖），所以 effect 不会重跑；
`localeWanted` 留着但没人执行。owner：
`packages/bizsim-pack/src/client/settings.mjs`。boundary：成功的保存后 locale
仍要写；locale 先切后保存、delayed locale vs later save、无 workspace 不变；
保存失败后 pending locale 要执行或可见失败。证伪：失败保存后 en 被写入/报
localeError，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/client/probe-lifecycle.mjs` 的 P1：
mount 真 `SettingsTab`/`SettingsEntry`，把 locale 切 en；在 pace 保存 pending
时 release 500；900ms 后 `posts=1`、`localePosts=0`、`localeError=null`。

## 本该红的检查

cockpit 的 “The client records the interface locale”（`openspec/specs/cockpit/spec.md`
run settings）与 “writes serialize and recover”。现有
[cockpit-settings-client.spec.mjs](../../tests/contracts/cockpit-settings-client.spec.mjs)
覆盖 locale retry 单独、delayed locale-vs-save，没有覆盖 locale-vs-**failed**
save。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-141（the list or form keeps its last good face）
- 同组: BUG-141-cases-no-refetch-on-list-change（primary）

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `a failed save still hands the pending locale off`
  同时保持成功保存、locale retry、delayed locale-vs-save、无 workspace。

## 红绿证据

- 先红: `node --test --test-name-pattern="a failed save still hands the pending locale off" tests/contracts/cockpit-settings-client.spec.mjs` -> 飞行中的 save 失败后，待处理的 locale 从未写入（900ms 后仍无 locale POST）
- 后绿: 同一命令 -> pass；两个文件相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-160-settings-locale-starved-by-failed-save`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/settings.mjs b/packages/bizsim-pack/src/client/settings.mjs
index 822164e..0ca1163 100644
--- a/packages/bizsim-pack/src/client/settings.mjs
+++ b/packages/bizsim-pack/src/client/settings.mjs
@@ -139,11 +139,6 @@ import { normalizePath } from './store.mjs';
             current.saving = false;
             current.saveError = error.message;
             notifySettings(current);
-            // A failed user save must not starve a pending locale handoff: the
-            // interface language still has to reach the file.
-            if (current.localeWanted && (!next || next.locale !== current.localeWanted)) {
-              scheduleLocaleRetry(current, current.localeWanted);
-            }
             return null;
           });
       };
```

## 修复关联

fixed by `cockpit-cases-settings-freshness`；落地 `src/client/settings.mjs`（save 的 catch 在 localeWanted 且本次 save 未带 locale 时调度 locale retry），回归在 `tests/contracts/cockpit-settings-client.spec.mjs`。

本卡的补丁只包含 reintroduce 自己症状的最小 hunk（141: `useCases` 依赖；145: cases 错误分支；160: save 的 locale 调度；161: read 的 writeSeq 守卫）。
