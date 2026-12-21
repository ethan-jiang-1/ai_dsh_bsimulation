---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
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

- 编组: solo
- 不并组: none

## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.ts :: a read started during an in-flight save does not revert the saved settings
- 必须保持：Existing read-superseded-by-save and delayed-locale-write serialization cases stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/settings.ts` (`loadSettings` / `saveSettings` / `subscribeSettings`)
- 契约: `openspec/specs/cockpit/projection/spec.md`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

