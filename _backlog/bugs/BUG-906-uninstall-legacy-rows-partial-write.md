---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-906: bsim uninstall --legacy-rows edits the profile patch before the setup-record removal and leaves a partial uninstall on failure

## 症状

openspec/specs/platform/deployment/spec.md — "Clean and uninstall remove only deployment metadata": ... SHALL delete only deployment metadata under `$DSH_HOME/bizsim`, leaving cases, sessions, workspaces, profiles, installed pack, and profile patches untouched ... `uninstall` SHALL be idempotent ...; destructive commands refuse with zero filesystem mutation.

With canonical 0.3.x rows in `<profile>/cordis.patch.yml` and a setup record whose removal fails (read-only `<home>/bizsim` or corrupt `setup.json`), `bsim uninstall --legacy-rows` exits 2 but the 4 legacy rows have already been removed from the profile patch; the setup record remains. Retry reports `rowsRemoved: []`. Observed patchChanged true, legacyRowsLeft 1, setupRecordStillThere true.

## 根因

`commands/uninstall.ts` L72-84 runs `removeRows` → `writeProfilePatch` first, then `removeSetup(home, profile)` (L84), which throws (EACCES / invalid setup.json). There is no rollback of the already-written patch.

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-05-uninstall-legacy-partial.mjs`

## 本该红的检查

The uninstall suite only exercises successful removals and missing records; no fault-injection e2e that makes the record removal fail after the patch write.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/uninstall.e2e.ts :: a failed setup-record removal leaves the profile patch byte-identical
- 必须保持：Successful uninstall and idempotent retry stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

