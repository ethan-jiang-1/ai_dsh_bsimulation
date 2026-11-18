---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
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

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/settings.mjs`。同类位置：
[BUG-161](BUG-161-settings-read-after-save-stale.md) 的 read/write 串行。
